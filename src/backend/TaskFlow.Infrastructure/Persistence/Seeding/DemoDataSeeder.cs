using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TaskFlow.Domain;

namespace TaskFlow.Infrastructure.Persistence.Seeding;

/// <summary>
/// Deterministic demo dataset (FR-028, data-model seed profile): curated,
/// fictional, and sized so search/filtering/pagination are worth demonstrating.
/// Runs only when the database is empty, so re-runs are safe. All credentials
/// below are fictional demo data for a local instance — not secrets.
/// </summary>
public static class DemoDataSeeder
{
    /// <summary>Shared password for every seeded demo account (documented in README).</summary>
    public const string DemoPassword = "TaskFlow!Demo2026";

    private const int RandomSeed = 20260723;

    private static readonly string[] Verbs =
    [
        "Fix", "Implement", "Design", "Refactor", "Document", "Investigate",
        "Optimize", "Review", "Update", "Migrate", "Test", "Polish",
    ];

    private static readonly string[] Subjects =
    [
        "login redirect loop", "dashboard load time", "user onboarding flow",
        "email notification templates", "search relevance ranking", "database connection pooling",
        "error reporting pipeline", "mobile navigation drawer", "billing reconciliation job",
        "API rate limit handling", "session expiry handling", "dark mode palette",
        "CSV export encoding", "audit log retention", "password strength meter",
        "webhook retry logic", "image upload validation", "cache invalidation strategy",
        "release notes automation", "accessibility contrast issues",
    ];

    private static readonly string[] CommentBodies =
    [
        "Looks good to me — shipping it.",
        "Blocked on the API contract; details in the description.",
        "Can we split this into two smaller tasks?",
        "Repro steps added, happens on every second login.",
        "Moved to review, please take a look today.",
        "This needs a decision from the design side first.",
        "Tests are green locally, waiting on CI.",
        "Bumping priority — a customer reported the same issue.",
        "I'll pair with you on this tomorrow morning.",
        "Root cause was the stale cache entry, fix incoming.",
        "Renamed per our naming convention.",
        "Deferring the edge cases to a follow-up task.",
    ];

    private static readonly (string Name, string? Description)[] ProjectSeeds =
    [
        ("Website Redesign", "Marketing site refresh: new visual language, CMS migration, and performance budget."),
        ("Mobile App Launch", "Everything needed to ship the v1 companion app to both stores."),
        ("API Platform", "Public API hardening: versioning, quotas, and developer documentation."),
        ("Internal Tools", "Small quality-of-life tools for support and operations teams."),
    ];

    private static readonly (string Name, string Color)[] LabelSeeds =
    [
        ("bug", "#D73A4A"), ("feature", "#0E8A16"), ("docs", "#0075CA"), ("design", "#CC5DE8"),
    ];

    public static async Task<bool> SeedIfEmptyAsync(
        DbContext db, IPasswordHasher<User> passwordHasher, TimeProvider timeProvider, CancellationToken cancellationToken)
    {
        if (await db.Set<User>().AnyAsync(cancellationToken))
        {
            return false;
        }

        var random = new Random(RandomSeed);
        var nowUtc = timeProvider.GetUtcNow().UtcDateTime;
        var today = DateOnly.FromDateTime(nowUtc);

        // Users: 1 Admin + 7 Members, fictional local addresses.
        var people = new (string Email, string Name, UserRole Role)[]
        {
            ("admin@taskflow.local", "Ada Admin", UserRole.Admin),
            ("taylor@taskflow.local", "Taylor Reed", UserRole.Member),
            ("jordan@taskflow.local", "Jordan Blake", UserRole.Member),
            ("sam@taskflow.local", "Sam Carter", UserRole.Member),
            ("riley@taskflow.local", "Riley Nguyen", UserRole.Member),
            ("casey@taskflow.local", "Casey Flores", UserRole.Member),
            ("morgan@taskflow.local", "Morgan Idris", UserRole.Member),
            ("avery@taskflow.local", "Avery Sokol", UserRole.Member),
        };
        var users = people.Select(p =>
        {
            var user = new User
            {
                Id = Guid.CreateVersion7(),
                Email = p.Email,
                DisplayName = p.Name,
                PasswordHash = string.Empty,
                Role = p.Role,
                CreatedAtUtc = nowUtc.AddDays(-90),
                UpdatedAtUtc = nowUtc.AddDays(-90),
            };
            user.PasswordHash = passwordHasher.HashPassword(user, DemoPassword);
            return user;
        }).ToList();
        db.Set<User>().AddRange(users);

        var titles = Verbs.SelectMany(v => Subjects.Select(s => $"{v} {s}")).ToList(); // 240 unique
        Shuffle(titles, random);
        var titleIndex = 0;

        foreach (var (projectSeed, projectNumber) in ProjectSeeds.Select((p, i) => (p, i)))
        {
            var owner = users[1 + (projectNumber % 7)];
            var project = new Project
            {
                Id = Guid.CreateVersion7(),
                Name = projectSeed.Name,
                Description = projectSeed.Description,
                OwnerId = owner.Id,
                CreatedAtUtc = nowUtc.AddDays(-80 + (projectNumber * 5)),
                UpdatedAtUtc = nowUtc.AddDays(-80 + (projectNumber * 5)),
            };
            db.Set<Project>().Add(project);

            // Membership: owner + admin + 3–5 further members.
            var members = new List<User> { owner };
            members.AddRange(users.Where(u => u != owner)
                .OrderBy(_ => random.Next())
                .Take(3 + random.Next(3)));
            if (!members.Contains(users[0]))
            {
                members.Add(users[0]);
            }

            db.Set<ProjectMember>().AddRange(members.Select(m => new ProjectMember
            {
                ProjectId = project.Id,
                UserId = m.Id,
                AddedAtUtc = project.CreatedAtUtc,
            }));

            var labels = LabelSeeds.Select(l => new Label
            {
                Id = Guid.CreateVersion7(),
                ProjectId = project.Id,
                Name = l.Name,
                NormalizedName = l.Name.ToLowerInvariant(),
                Color = l.Color,
                CreatedAtUtc = project.CreatedAtUtc,
                UpdatedAtUtc = project.CreatedAtUtc,
            }).ToList();
            db.Set<Label>().AddRange(labels);

            for (var i = 0; i < 60; i++)
            {
                var title = titles[titleIndex++];
                var status = (i % 20) switch
                {
                    < 6 => TaskItemStatus.ToDo,
                    < 12 => TaskItemStatus.InProgress,
                    < 15 => TaskItemStatus.InReview,
                    _ => TaskItemStatus.Done,
                };
                var priority = (TaskPriority)(random.Next(10) switch { < 3 => 0, < 7 => 1, < 9 => 2, _ => 3 });
                var createdAt = nowUtc.AddDays(-random.Next(1, 60)).AddHours(-random.Next(0, 12));

                // ~60% carry a due date; roughly 15% of not-Done tasks are overdue.
                DateOnly? dueDate = null;
                if (random.Next(10) < 6)
                {
                    var overdueCandidate = status != TaskItemStatus.Done && random.Next(100) < 25;
                    dueDate = overdueCandidate
                        ? today.AddDays(-random.Next(1, 20))
                        : today.AddDays(random.Next(1, 45));
                }

                var assignee = random.Next(10) < 8 ? members[random.Next(members.Count)] : null;
                var creator = members[random.Next(members.Count)];

                var task = new TaskItem
                {
                    Id = Guid.CreateVersion7(),
                    ProjectId = project.Id,
                    Title = title,
                    Description = random.Next(10) < 7
                        ? $"{title} — captured during the {project.Name} planning session. See the linked notes for context."
                        : null,
                    Status = status,
                    Priority = priority,
                    DueDate = dueDate,
                    AssigneeId = assignee?.Id,
                    CreatedAtUtc = createdAt,
                    UpdatedAtUtc = createdAt,
                };
                db.Set<TaskItem>().Add(task);

                foreach (var label in labels.OrderBy(_ => random.Next()).Take(random.Next(3)))
                {
                    db.Set<TaskLabel>().Add(new TaskLabel { TaskId = task.Id, LabelId = label.Id });
                }

                db.Set<TaskActivity>().AddRange(
                    BuildHistory(task, creator, assignee, members, random));

                if (i % 8 < 3)
                {
                    var commentCount = 1 + random.Next(2);
                    for (var c = 0; c < commentCount; c++)
                    {
                        var author = members[random.Next(members.Count)];
                        var commentedAt = createdAt.AddHours(random.Next(1, 96));
                        db.Set<Comment>().Add(new Comment
                        {
                            Id = Guid.CreateVersion7(),
                            TaskId = task.Id,
                            AuthorId = author.Id,
                            Body = CommentBodies[random.Next(CommentBodies.Length)],
                            CreatedAtUtc = commentedAt,
                            UpdatedAtUtc = commentedAt,
                        });
                    }
                }
            }
        }

        await db.SaveChangesAsync(cancellationToken);
        return true;
    }

    /// <summary>
    /// A coherent audit trail consistent with the task's final state: creation,
    /// then the status path To Do → … → final, plus assignee/priority/due-date
    /// entries where the final state differs from the defaults (FR-024).
    /// </summary>
    private static List<TaskActivity> BuildHistory(
        TaskItem task, User creator, User? assignee, List<User> members, Random random)
    {
        var entries = new List<TaskActivity>();
        var at = task.CreatedAtUtc;

        void Add(ActivityType type, ActivityField? field, string? oldValue, string? newValue, Guid actorId)
        {
            at = at.AddHours(random.Next(2, 30));
            entries.Add(new TaskActivity
            {
                Id = Guid.CreateVersion7(),
                TaskId = task.Id,
                ActorId = actorId,
                Type = type,
                Field = field,
                OldValue = oldValue,
                NewValue = newValue,
                OccurredAtUtc = at,
            });
        }

        entries.Add(new TaskActivity
        {
            Id = Guid.CreateVersion7(),
            TaskId = task.Id,
            ActorId = creator.Id,
            Type = ActivityType.Created,
            OccurredAtUtc = task.CreatedAtUtc,
        });

        if (assignee is not null)
        {
            Add(ActivityType.FieldChanged, ActivityField.Assignee, null, assignee.DisplayName, creator.Id);
        }

        if (task.Priority != TaskPriority.Medium)
        {
            Add(ActivityType.FieldChanged, ActivityField.Priority, "Medium", task.Priority.ToDisplay(), creator.Id);
        }

        if (task.DueDate is { } due)
        {
            Add(ActivityType.FieldChanged, ActivityField.DueDate, null, due.ToString("yyyy-MM-dd"), creator.Id);
        }

        var actor = (assignee ?? members[random.Next(members.Count)]).Id;
        (TaskItemStatus From, TaskItemStatus To)[] path = task.Status switch
        {
            TaskItemStatus.InProgress => [(TaskItemStatus.ToDo, TaskItemStatus.InProgress)],
            TaskItemStatus.InReview =>
            [
                (TaskItemStatus.ToDo, TaskItemStatus.InProgress),
                (TaskItemStatus.InProgress, TaskItemStatus.InReview),
            ],
            TaskItemStatus.Done =>
            [
                (TaskItemStatus.ToDo, TaskItemStatus.InProgress),
                (TaskItemStatus.InProgress, TaskItemStatus.Done),
            ],
            _ => [],
        };
        foreach (var (from, to) in path)
        {
            Add(ActivityType.FieldChanged, ActivityField.Status, from.ToDisplay(), to.ToDisplay(), actor);
        }

        return entries;
    }

    private static void Shuffle<T>(List<T> list, Random random)
    {
        for (var i = list.Count - 1; i > 0; i--)
        {
            var j = random.Next(i + 1);
            (list[i], list[j]) = (list[j], list[i]);
        }
    }
}
