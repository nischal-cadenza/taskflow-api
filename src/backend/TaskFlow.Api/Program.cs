using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpLogging;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using TaskFlow.Api.Endpoints;
using TaskFlow.Api.Infrastructure;
using TaskFlow.Application;
using TaskFlow.Application.Common;
using TaskFlow.Domain;
using TaskFlow.Infrastructure;
using TaskFlow.Infrastructure.Persistence;
using TaskFlow.Infrastructure.Persistence.Seeding;
using TaskFlow.Infrastructure.Security;

var builder = WebApplication.CreateBuilder(args);

// Structured JSON logging via the built-in provider (research R9).
builder.Logging.ClearProviders();
builder.Logging.AddJsonConsole();
builder.Services.AddHttpLogging(options => options.LoggingFields =
    HttpLoggingFields.RequestMethod
    | HttpLoggingFields.RequestPath
    | HttpLoggingFields.ResponseStatusCode
    | HttpLoggingFields.Duration);

builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddApplication();

// Built-in .NET 10 minimal-API validation over DataAnnotations (research R5).
builder.Services.AddValidation();

// RFC 9457 everywhere (constitution VI).
builder.Services.AddProblemDetails(options => options.CustomizeProblemDetails =
    context => context.ProblemDetails.Extensions.TryAdd("traceId", context.HttpContext.TraceIdentifier));
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

// Binding failures must reach the exception handler so they answer in the
// problem+json shape like every other error. Left to its default this is on in
// Development only, and what the framework does with it otherwise has varied
// between runtime patches — so pin it rather than inherit either behaviour.
builder.Services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = true);

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    options.SerializerOptions.Converters.Add(new OptionalJsonConverterFactory());
});

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtSettings>>((options, jwt) =>
    {
        var settings = jwt.Value;
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = settings.Issuer,
            ValidateAudience = true,
            ValidAudience = settings.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.SigningKey)),
            ClockSkew = TimeSpan.FromSeconds(30),
        };
    });
builder.Services.AddAuthorization();

builder.Services.AddOpenApi();
builder.Services.AddHealthChecks().AddDbContextCheck<TaskFlowDbContext>("database");

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options => options.AddPolicy("Frontend", policy =>
    policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseHttpLogging();
app.UseCors("Frontend");
app.UseAuthentication();
app.UseAuthorization();

// The OpenAPI document is part of the product (FR-029); Swagger UI, migration
// and demo seeding are Development conveniences.
app.MapOpenApi();
if (app.Environment.IsDevelopment())
{
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "TaskFlow API v1");
        options.RoutePrefix = "swagger";
    });

    using var scope = app.Services.CreateScope();

    // Fail fast on configuration (e.g. missing Jwt:SigningKey) BEFORE touching
    // the database, so a misconfigured host never half-initializes state.
    _ = scope.ServiceProvider.GetRequiredService<IOptions<JwtSettings>>().Value;

    var database = scope.ServiceProvider.GetRequiredService<TaskFlowDbContext>();
    await database.Database.MigrateAsync();

    var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();
    var timeProvider = scope.ServiceProvider.GetRequiredService<TimeProvider>();
    if (await DemoDataSeeder.SeedIfEmptyAsync(database, hasher, timeProvider, CancellationToken.None))
    {
        app.Logger.LogInformation(
            "Seeded demo data (admin@taskflow.local — see README for the demo password)");
    }
}

app.MapHealthChecks("/health", new HealthCheckOptions { ResponseWriter = HealthResponseWriter.WriteAsync });

var api = app.MapGroup("/api/v1");
api.MapAuthEndpoints();
api.MapUserEndpoints();
api.MapProjectEndpoints();
api.MapTaskEndpoints();
api.MapCommentEndpoints();
api.MapLabelEndpoints();
api.MapActivityEndpoints();

app.Run();

// Exposes the implicit Program class to WebApplicationFactory in integration tests.
public partial class Program;
