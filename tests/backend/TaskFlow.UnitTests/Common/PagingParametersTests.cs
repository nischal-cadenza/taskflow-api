using FluentAssertions;
using TaskFlow.Application.Common;

namespace TaskFlow.UnitTests.Common;

public class PagingParametersTests
{
    [Theory]
    [InlineData(1, 20, 1, 20, 0)]
    [InlineData(3, 20, 3, 20, 40)]
    [InlineData(0, 20, 1, 20, 0)]          // page floors at 1
    [InlineData(-5, 20, 1, 20, 0)]
    [InlineData(1, 0, 1, 1, 0)]            // pageSize floors at 1
    [InlineData(1, 1000, 1, 100, 0)]       // pageSize caps at 100
    public void Normalizes_page_and_size(
        int page, int pageSize, int expectedPage, int expectedSize, int expectedSkip)
    {
        var paging = new PagingParameters(page, pageSize);

        paging.Page.Should().Be(expectedPage);
        paging.PageSize.Should().Be(expectedSize);
        paging.Skip.Should().Be(expectedSkip);
    }

    [Theory]
    [InlineData(int.MaxValue, 100)]
    [InlineData(int.MaxValue, 1)]
    [InlineData(67_108_865, 64)]   // (page-1)*64 wraps to exactly 0 in int arithmetic
    [InlineData(21_474_837, 100)]
    [InlineData(1_000_000_000, 7)]
    public void Skip_never_overflows_into_a_wrong_offset(int page, int pageSize)
    {
        var paging = new PagingParameters(page, pageSize);

        // An overflowing offset silently serves the WRONG page: the row offset
        // wraps back toward zero and the caller is handed page 1 while the
        // envelope claims the page they asked for.
        paging.Skip.Should().BeGreaterThanOrEqualTo(0, "a wrapped offset is a negative or bogus skip");
        (((long)paging.Page - 1) * paging.PageSize)
            .Should().Be(paging.Skip, "the offset must match the page actually served");
    }

    [Fact]
    public void An_absurd_page_is_clamped_rather_than_silently_serving_page_one()
    {
        var paging = new PagingParameters(67_108_865, 64);

        paging.Skip.Should().BeGreaterThan(0, "asking far past the end must not resolve to the first page");
    }
}
