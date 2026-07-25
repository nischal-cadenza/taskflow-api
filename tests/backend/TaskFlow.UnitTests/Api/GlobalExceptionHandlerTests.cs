using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using TaskFlow.Api.Infrastructure;

namespace TaskFlow.UnitTests.Api;

public class GlobalExceptionHandlerTests
{
    private static (GlobalExceptionHandler Handler, HttpContext Context, List<ProblemDetailsContext> Written) Build()
    {
        var written = new List<ProblemDetailsContext>();
        var service = new Mock<IProblemDetailsService>();
        service
            .Setup(s => s.TryWriteAsync(It.IsAny<ProblemDetailsContext>()))
            .Callback<ProblemDetailsContext>(written.Add)
            .ReturnsAsync(true);

        var handler = new GlobalExceptionHandler(
            NullLogger<GlobalExceptionHandler>.Instance, service.Object);
        return (handler, new DefaultHttpContext(), written);
    }

    [Fact]
    public async Task An_unreadable_request_is_answered_with_its_own_client_status()
    {
        var (handler, context, written) = Build();

        // What ASP.NET throws for a malformed body or an unparseable bound
        // parameter when ThrowOnBadRequest is on (the Development default).
        var handled = await handler.TryHandleAsync(
            context, new BadHttpRequestException("Failed to read parameter.", 400), CancellationToken.None);

        handled.Should().BeTrue();
        context.Response.StatusCode.Should().Be(StatusCodes.Status400BadRequest,
            "a request the platform cannot read is the caller's mistake, not a server fault");
        written.Should().ContainSingle()
            .Which.ProblemDetails.Status.Should().Be(StatusCodes.Status400BadRequest);
    }

    [Fact]
    public async Task An_oversized_request_keeps_its_413()
    {
        var (handler, context, written) = Build();

        await handler.TryHandleAsync(
            context,
            new BadHttpRequestException("Request body too large.", StatusCodes.Status413PayloadTooLarge),
            CancellationToken.None);

        context.Response.StatusCode.Should().Be(StatusCodes.Status413PayloadTooLarge);
        written.Should().ContainSingle()
            .Which.ProblemDetails.Status.Should().Be(StatusCodes.Status413PayloadTooLarge);
    }

    [Fact]
    public async Task A_genuine_fault_is_still_a_500()
    {
        var (handler, context, written) = Build();

        await handler.TryHandleAsync(
            context, new InvalidOperationException("something broke"), CancellationToken.None);

        context.Response.StatusCode.Should().Be(StatusCodes.Status500InternalServerError);
        written.Should().ContainSingle()
            .Which.ProblemDetails.Status.Should().Be(StatusCodes.Status500InternalServerError);
    }

    [Fact]
    public async Task No_response_ever_carries_the_exception_message()
    {
        var (handler, context, written) = Build();

        await handler.TryHandleAsync(
            context, new InvalidOperationException("connection string=secret"), CancellationToken.None);

        var problem = written.Should().ContainSingle().Subject.ProblemDetails;
        problem.Detail.Should().BeNull();
        problem.Title.Should().NotContain("secret");
    }
}
