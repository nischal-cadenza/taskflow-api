using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using TaskFlow.Api.Infrastructure;
using TaskFlow.Application.Common;

namespace TaskFlow.UnitTests.Api;

public class ResultMappingTests
{
    [Fact]
    public void Validation_errors_map_to_400_with_field_level_messages()
    {
        var error = ServiceError.Validation("title", "Title is required.");

        var result = ServiceResult<string>.Failure(error).ToOk();

        var problem = result.Should().BeOfType<ValidationProblem>().Subject;
        problem.StatusCode.Should().Be(StatusCodes.Status400BadRequest);
        problem.ProblemDetails.Errors.Should().ContainKey("title")
            .WhoseValue.Should().Contain("Title is required.");
    }

    [Theory]
    [InlineData(ServiceErrorKind.Unauthorized, StatusCodes.Status401Unauthorized)]
    [InlineData(ServiceErrorKind.Forbidden, StatusCodes.Status403Forbidden)]
    [InlineData(ServiceErrorKind.NotFound, StatusCodes.Status404NotFound)]
    [InlineData(ServiceErrorKind.Conflict, StatusCodes.Status409Conflict)]
    public void Each_error_kind_maps_to_its_status_code_with_the_message_as_detail(
        ServiceErrorKind kind, int expectedStatus)
    {
        var error = kind switch
        {
            ServiceErrorKind.Unauthorized => ServiceError.Unauthorized("who are you"),
            ServiceErrorKind.Forbidden => ServiceError.Forbidden("not yours"),
            ServiceErrorKind.NotFound => ServiceError.NotFound("nothing here"),
            _ => ServiceError.Conflict("already exists"),
        };

        var result = ServiceResult.Failure(error).ToNoContent();

        var problem = result.Should().BeOfType<ProblemHttpResult>().Subject;
        problem.StatusCode.Should().Be(expectedStatus);
        problem.ProblemDetails.Detail.Should().Be(error.Message);
    }

    [Fact]
    public void Success_maps_to_200_with_the_value()
    {
        var result = ServiceResult<int>.Success(42).ToOk();

        result.Should().BeOfType<Ok<int>>().Which.Value.Should().Be(42);
    }

    [Fact]
    public void Success_without_value_maps_to_204()
    {
        ServiceResult.Success().ToNoContent().Should().BeOfType<NoContent>();
    }

    [Fact]
    public void Created_maps_to_201_with_location()
    {
        var result = ServiceResult<int>.Success(7).ToCreated(v => $"/api/v1/things/{v}");

        var created = result.Should().BeOfType<Created<int>>().Subject;
        created.Location.Should().Be("/api/v1/things/7");
        created.Value.Should().Be(7);
    }
}
