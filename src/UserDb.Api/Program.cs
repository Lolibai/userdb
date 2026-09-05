using UserDb.Api.Realtime;
using UserDb.Api.Setup;

var builder = WebApplication.CreateBuilder(args);

EnvironmentFile.Load(builder.Environment);
builder.Configuration.AddEnvironmentVariables();

builder.Services
    .AddMongo(builder.Configuration)
    .AddSecurity(builder.Configuration)
    .AddDomain()
    .AddApiDocs();

builder.Services.AddControllers();
builder.Services.AddSignalR();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<DomainExceptionHandler>();

builder.Services.AddFrontendCors(builder.Configuration);

var app = builder.Build();

// The directory has no anonymous registration, so a fresh deployment needs a
// first account from configuration or nobody can ever log in.
using (var scope = app.Services.CreateScope())
{
    await AdminSeeder.SeedAsync(
        scope.ServiceProvider.GetRequiredService<UserDb.Domain.Abstractions.IUserRepository>(),
        scope.ServiceProvider.GetRequiredService<UserDb.Domain.Abstractions.IPasswordHasher>(),
        app.Configuration);
}

app.UseExceptionHandler();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.UseSwagger(options => options.RouteTemplate = "api-docs/{documentName}.json");
app.UseSwaggerUI(options =>
{
    options.RoutePrefix = "api-docs";
    options.SwaggerEndpoint("/api-docs/v1.json", "userdb API v1");
    options.DocumentTitle = "userdb API";
    options.DisplayRequestDuration();
});

app.MapControllers();
app.MapHub<PresenceHub>("/hubs/presence");

app.Run();

/// <summary>Exposed so the integration tests can boot the real pipeline.</summary>
public partial class Program;
