using System.Security.Claims;
using FluentAssertions;
using TaskFlow.Api.Infrastructure;

namespace TaskFlow.UnitTests.Api;

public class CurrentUserTests
{
    [Fact]
    public void GetUserId_reads_the_sub_claim()
    {
        var id = Guid.CreateVersion7();
        var principal = new ClaimsPrincipal(new ClaimsIdentity([new Claim("sub", id.ToString())], "test"));

        principal.GetUserId().Should().Be(id);
    }

    [Fact]
    public void GetUserId_throws_for_a_principal_without_a_valid_sub()
    {
        var principal = new ClaimsPrincipal(new ClaimsIdentity());

        var act = () => principal.GetUserId();

        act.Should().Throw<InvalidOperationException>();
    }
}
