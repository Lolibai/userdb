namespace UserDb.Api.Setup;

public static class EnvironmentFile
{
    /// <summary>
    /// Development reads <c>.env.dev</c>, everything else <c>.env</c>;
    /// <c>ENV_FILE</c> overrides both. Mirrors how the Node versions behaved.
    /// </summary>
    public static string Resolve(IHostEnvironment environment) =>
        Environment.GetEnvironmentVariable("ENV_FILE")
        ?? (environment.IsDevelopment() ? ".env.dev" : ".env");

    /// <summary>
    /// Finds the env file by walking up from <paramref name="startDirectory"/>.
    /// The content root is the project folder, but the file lives beside the
    /// solution, so looking only in the content root never finds it.
    /// </summary>
    public static string? Locate(string fileName, string startDirectory)
    {
        if (Path.IsPathRooted(fileName))
        {
            return File.Exists(fileName) ? fileName : null;
        }

        for (var dir = new DirectoryInfo(startDirectory); dir is not null; dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, fileName);
            if (File.Exists(candidate))
            {
                return candidate;
            }
        }

        return null;
    }

    /// <summary>Loads the file if one is found. A missing file is not an error.</summary>
    public static void Load(IHostEnvironment environment)
    {
        var path = Locate(Resolve(environment), environment.ContentRootPath);
        if (path is not null)
        {
            DotNetEnv.Env.Load(path);
        }
    }
}
