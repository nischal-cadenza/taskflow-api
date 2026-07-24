using Microsoft.Extensions.DependencyInjection;
using TaskFlow.Application.Auth;
using TaskFlow.Application.Common;
using TaskFlow.Application.Projects;
using TaskFlow.Application.Tasks;

namespace TaskFlow.Application;

public static class DependencyInjection
{
    /// <summary>Feature services register here as user stories are implemented.</summary>
    public static IServiceCollection AddApplication(this IServiceCollection services)
        => services
            .AddScoped<ProjectAccessGuard>()
            .AddScoped<ActivityRecorder>()
            .AddScoped<AuthService>()
            .AddScoped<ProjectService>()
            .AddScoped<TaskService>()
            .AddScoped<TaskQueryService>()
            .AddScoped<Users.UserService>()
            .AddScoped<Comments.CommentService>()
            .AddScoped<Labels.LabelService>()
            .AddScoped<Activity.ActivityService>();
}
