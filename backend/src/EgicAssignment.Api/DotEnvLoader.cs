namespace EgicAssignment.Api;

public static class DotEnvLoader
{
    public static void LoadFromNearestEnvFile()
    {
        var current = Directory.GetCurrentDirectory();
        for (var depth = 0; depth < 5 && !string.IsNullOrEmpty(current); depth++)
        {
            var envPath = Path.Combine(current, ".env");
            if (File.Exists(envPath))
            {
                LoadFile(envPath);
                return;
            }
            current = Directory.GetParent(current)?.FullName ?? string.Empty;
        }
    }

    private static void LoadFile(string filePath)
    {
        foreach (var rawLine in File.ReadAllLines(filePath))
        {
            var line = rawLine.Trim();
            if (string.IsNullOrEmpty(line) || line.StartsWith('#'))
            {
                continue;
            }

            var eqIdx = line.IndexOf('=');
            if (eqIdx <= 0)
            {
                continue;
            }

            var key = line[..eqIdx].Trim();
            var value = line[(eqIdx + 1)..].Trim();
            if (value.Length >= 2 &&
                ((value.StartsWith('"') && value.EndsWith('"')) ||
                 (value.StartsWith('\'') && value.EndsWith('\''))))
            {
                value = value[1..^1];
            }

            if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable(key)))
            {
                Environment.SetEnvironmentVariable(key, value);
            }
        }
    }
}
