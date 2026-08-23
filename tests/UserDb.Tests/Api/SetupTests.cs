using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using NSubstitute;
using UserDb.Api.Setup;
using UserDb.Domain.Exceptions;

namespace UserDb.Tests.Api;

public sealed class ServiceRegistrationTests
{
    private static IConfiguration ConfigWith(string key, string? value) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection([new KeyValuePair<string, string?>(key, value)])
            .Build();

    [Fact]
    public void Require_returns_a_present_value() =>
        Assert.Equal("value", ServiceRegistration.Require(ConfigWith("KEY", "value"), "KEY"));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Require_names_the_missing_key(string? value)
    {
        var error = Assert.Throws<InvalidOperationException>(
            () => ServiceRegistration.Require(ConfigWith("KEY", value), "KEY"));

        Assert.Contains("KEY is not set", error.Message);
    }
}

public sealed class EnvironmentFileTests
{
    private static IHostEnvironment Environment(string name)
    {
        var environment = Substitute.For<IHostEnvironment>();
        environment.EnvironmentName.Returns(name);
        return environment;
    }

    [Fact]
    public void Resolve_reads_env_dev_in_development()
    {
        System.Environment.SetEnvironmentVariable("ENV_FILE", null);

        Assert.Equal(".env.dev", EnvironmentFile.Resolve(Environment(Environments.Development)));
    }

    [Fact]
    public void Resolve_reads_env_elsewhere()
    {
        System.Environment.SetEnvironmentVariable("ENV_FILE", null);

        Assert.Equal(".env", EnvironmentFile.Resolve(Environment(Environments.Production)));
    }

    [Fact]
    public void Resolve_lets_ENV_FILE_override()
    {
        System.Environment.SetEnvironmentVariable("ENV_FILE", ".env.custom");
        try
        {
            Assert.Equal(
                ".env.custom",
                EnvironmentFile.Resolve(Environment(Environments.Development)));
        }
        finally
        {
            System.Environment.SetEnvironmentVariable("ENV_FILE", null);
        }
    }

    [Fact]
    public void Locate_walks_up_from_the_content_root()
    {
        // The content root is the project folder, but the env file sits beside
        // the solution several levels up.
        var root = Directory.CreateTempSubdirectory().FullName;
        var nested = Path.Combine(root, "src", "Project");
        Directory.CreateDirectory(nested);
        File.WriteAllText(Path.Combine(root, ".env.probe"), "KEY=value");

        try
        {
            Assert.Equal(
                Path.Combine(root, ".env.probe"),
                EnvironmentFile.Locate(".env.probe", nested));
            Assert.Null(EnvironmentFile.Locate(".env.absent", nested));
        }
        finally
        {
            Directory.Delete(root, recursive: true);
        }
    }

    [Fact]
    public void Locate_honours_an_absolute_path()
    {
        var file = Path.GetTempFileName();
        try
        {
            Assert.Equal(file, EnvironmentFile.Locate(file, AppContext.BaseDirectory));
            Assert.Null(EnvironmentFile.Locate(file + ".absent", AppContext.BaseDirectory));
        }
        finally
        {
            File.Delete(file);
        }
    }

    [Fact]
    public void Load_reads_the_located_file_and_is_a_no_op_without_one()
    {
        var root = Directory.CreateTempSubdirectory().FullName;
        File.WriteAllText(Path.Combine(root, ".env.probe"), "USERDB_PROBE=loaded");

        var environment = Environment(Environments.Production);
        environment.ContentRootPath.Returns(root);

        try
        {
            System.Environment.SetEnvironmentVariable("ENV_FILE", ".env.probe");
            EnvironmentFile.Load(environment);
            Assert.Equal("loaded", System.Environment.GetEnvironmentVariable("USERDB_PROBE"));

            System.Environment.SetEnvironmentVariable("ENV_FILE", ".env.definitely-absent");
            EnvironmentFile.Load(environment);
        }
        finally
        {
            System.Environment.SetEnvironmentVariable("ENV_FILE", null);
            System.Environment.SetEnvironmentVariable("USERDB_PROBE", null);
            Directory.Delete(root, recursive: true);
        }
    }
}

public sealed class DomainExceptionHandlerTests
{
    public static TheoryData<Exception, int> Failures => new()
    {
        { new UserNotFoundException("abc"), StatusCodes.Status404NotFound },
        { new DuplicateUserNameException("ada"), StatusCodes.Status409Conflict },
        { new InvalidCredentialsException(), StatusCodes.Status401Unauthorized },
    };

    [Theory]
    [MemberData(nameof(Failures))]
    public void Map_translates_each_domain_failure(Exception exception, int expected) =>
        Assert.Equal(expected, DomainExceptionHandler.Map(exception)!.Value.Status);

    [Fact]
    public void Map_returns_null_for_anything_else() =>
        Assert.Null(DomainExceptionHandler.Map(new InvalidOperationException("boom")));

    [Fact]
    public async Task TryHandleAsync_writes_a_ProblemDetails_for_a_domain_failure()
    {
        var problemDetails = Substitute.For<IProblemDetailsService>();
        problemDetails.TryWriteAsync(Arg.Any<ProblemDetailsContext>()).Returns(true);
        var context = new DefaultHttpContext();

        var handled = await new DomainExceptionHandler(problemDetails)
            .TryHandleAsync(context, new UserNotFoundException("abc"), CancellationToken.None);

        Assert.True(handled);
        Assert.Equal(StatusCodes.Status404NotFound, context.Response.StatusCode);
    }

    [Fact]
    public async Task TryHandleAsync_declines_an_unknown_exception()
    {
        var problemDetails = Substitute.For<IProblemDetailsService>();

        var handled = await new DomainExceptionHandler(problemDetails).TryHandleAsync(
            new DefaultHttpContext(),
            new InvalidOperationException(),
            CancellationToken.None);

        // Declining lets the framework's default handler produce a 500.
        Assert.False(handled);
        await problemDetails.DidNotReceive().TryWriteAsync(Arg.Any<ProblemDetailsContext>());
    }
}
