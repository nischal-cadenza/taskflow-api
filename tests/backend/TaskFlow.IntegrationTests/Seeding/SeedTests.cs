using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TaskFlow.Domain;
using TaskFlow.Infrastructure.Persistence.Seeding;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Seeding;

public class SeedTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    [Fact]
    public async Task Seeding_fills_an_empty_database_with_the_documented_demo_profile_and_is_idempotent()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var hasher = new PasswordHasher<User>();

        var seededFirst = await app.WithDbAsync(db =>
            DemoDataSeeder.SeedIfEmptyAsync(db, hasher, TimeProvider.System, cancellationToken));
        seededFirst.Should().BeTrue("the database starts empty");

        var counts = await app.WithDbAsync(async db => new
        {
            Users = await db.Users.CountAsync(cancellationToken),
            Admins = await db.Users.CountAsync(u => u.Role == UserRole.Admin, cancellationToken),
            Projects = await db.Projects.CountAsync(cancellationToken),
            Tasks = await db.Tasks.CountAsync(cancellationToken),
            Labels = await db.Labels.CountAsync(cancellationToken),
            Comments = await db.Comments.CountAsync(cancellationToken),
            Activities = await db.TaskActivities.CountAsync(cancellationToken),
            Overdue = await db.Tasks.CountAsync(
                t => t.DueDate != null
                    && t.DueDate < DateOnly.FromDateTime(DateTime.UtcNow)
                    && t.Status != TaskItemStatus.Done,
                cancellationToken),
            AdminUser = await db.Users.SingleOrDefaultAsync(u => u.Email == "admin@taskflow.local", cancellationToken),
        });

        counts.Users.Should().Be(8, "1 Admin + 7 Members (data-model seed profile)");
        counts.Admins.Should().Be(1);
        counts.AdminUser.Should().NotBeNull();
        counts.Projects.Should().Be(4);
        counts.Tasks.Should().BeGreaterThanOrEqualTo(200, "FR-028/SC-004 need a meaningful volume");
        counts.Labels.Should().BeInRange(12, 16);
        counts.Comments.Should().BeGreaterThanOrEqualTo(100);
        counts.Activities.Should().BeGreaterThan(counts.Tasks, "every task has Created plus simulated changes");
        counts.Overdue.Should().BeGreaterThan(0, "the demo needs overdue tasks to show the filter");

        var seededAgain = await app.WithDbAsync(db =>
            DemoDataSeeder.SeedIfEmptyAsync(db, hasher, TimeProvider.System, cancellationToken));
        seededAgain.Should().BeFalse("seeding is a no-op when data exists (safe to re-run, FR-028)");

        var tasksAfter = await app.WithDbAsync(db => db.Tasks.CountAsync(cancellationToken));
        tasksAfter.Should().Be(counts.Tasks);

        // The documented demo credentials actually work.
        var token = await app.LoginAsync("admin@taskflow.local", DemoDataSeeder.DemoPassword, cancellationToken);
        token.Should().NotBeNullOrWhiteSpace();
    }
}
