using System.Text.Json;
using TaskFlow.Application.Common;
using TaskFlow.Application.Tasks;

namespace TaskFlow.UnitTests.Common;

public class OptionalJsonTests
{
    private static JsonSerializerOptions Options()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        options.Converters.Add(new OptionalJsonConverterFactory());
        return options;
    }

    [Fact]
    public void Omitted_properties_stay_unset()
    {
        var request = JsonSerializer.Deserialize<PatchTaskRequest>("""{"priority":"Critical"}""", Options())!;

        request.Priority.IsSet.Should().BeTrue();
        request.Priority.Value.Should().Be("Critical");
        request.Title.IsSet.Should().BeFalse();
        request.Description.IsSet.Should().BeFalse();
        request.DueDate.IsSet.Should().BeFalse();
        request.AssigneeId.IsSet.Should().BeFalse();
    }

    [Fact]
    public void Explicit_null_is_set_with_a_null_value()
    {
        var request = JsonSerializer.Deserialize<PatchTaskRequest>(
            """{"description":null,"dueDate":null,"assigneeId":null}""", Options())!;

        request.Description.IsSet.Should().BeTrue();
        request.Description.Value.Should().BeNull();
        request.DueDate.IsSet.Should().BeTrue();
        request.DueDate.Value.Should().BeNull();
        request.AssigneeId.IsSet.Should().BeTrue();
        request.AssigneeId.Value.Should().BeNull();
        request.Title.IsSet.Should().BeFalse();
    }

    [Fact]
    public void Values_round_trip()
    {
        var request = JsonSerializer.Deserialize<PatchTaskRequest>(
            """{"title":"New","dueDate":"2031-02-03"}""", Options())!;

        request.Title.Value.Should().Be("New");
        request.DueDate.Value.Should().Be(new DateOnly(2031, 2, 3));
    }
}
