using TaskFlow.Domain;

namespace TaskFlow.UnitTests.Domain;

public class EnumDisplayTests
{
    [Theory]
    [InlineData("Low", TaskPriority.Low)]
    [InlineData("Critical", TaskPriority.Critical)]
    public void Priority_display_strings_parse(string value, TaskPriority expected)
    {
        EnumDisplay.TryParsePriority(value, out var priority).Should().BeTrue();
        priority.Should().Be(expected);
    }

    [Theory]
    [InlineData("critical")]   // Display strings are case-sensitive.
    [InlineData("Urgent")]
    [InlineData("")]
    [InlineData("2")]          // The contract speaks display strings, not ordinals.
    [InlineData("99")]
    public void Priority_rejects_anything_that_is_not_a_display_string(string value)
        => EnumDisplay.TryParsePriority(value, out _).Should().BeFalse();

    [Theory]
    [InlineData("To Do", TaskItemStatus.ToDo)]
    [InlineData("In Progress", TaskItemStatus.InProgress)]
    [InlineData("In Review", TaskItemStatus.InReview)]
    [InlineData("Done", TaskItemStatus.Done)]
    public void Status_display_strings_round_trip(string value, TaskItemStatus expected)
    {
        EnumDisplay.TryParseStatus(value, out var status).Should().BeTrue();
        status.Should().Be(expected);
        status.ToDisplay().Should().Be(value);
    }

    [Theory]
    [InlineData("ToDo")]
    [InlineData("1")]
    [InlineData("")]
    public void Status_rejects_anything_that_is_not_a_display_string(string value)
        => EnumDisplay.TryParseStatus(value, out _).Should().BeFalse();
}
