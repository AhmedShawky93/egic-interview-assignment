using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Configuration;

namespace EgicAssignment.Infrastructure.Reporting;

public partial class EmailSenderService(IConfiguration configuration)
{
    public static List<string> ParseAndValidateEmails(IEnumerable<string>? rawEmails)
    {
        var result = new List<string>();
        if (rawEmails is null)
        {
            return result;
        }

        foreach (var entry in rawEmails)
        {
            foreach (var part in (entry ?? string.Empty).Split([',', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                if (!IsValidEmailAddress(part))
                {
                    throw new ArgumentException($"Invalid email address '{part}'.");
                }

                if (!result.Contains(part, StringComparer.OrdinalIgnoreCase))
                {
                    result.Add(part);
                }
            }
        }

        if (result.Count == 0)
        {
            throw new ArgumentException("At least one valid recipient email address is required.");
        }

        return result;
    }

    public static bool IsValidEmailAddress(string? email)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return false;
        }

        return MailAddress.TryCreate(email.Trim(), out var parsed) &&
               parsed.Address.Equals(email.Trim(), StringComparison.OrdinalIgnoreCase) &&
               EmailDomainRegex().IsMatch(parsed.Host);
    }

    public async Task SendReportEmailAsync(
        IReadOnlyList<string> recipients,
        string subject,
        string htmlBody,
        byte[] attachmentBytes,
        string attachmentFileName,
        string attachmentContentType,
        CancellationToken cancellationToken = default)
    {
        var host = GetSetting("SMTP_HOST", "Smtp:Host");
        var portStr = GetSetting("SMTP_PORT", "Smtp:Port");
        var username = GetSetting("SMTP_USERNAME", "Smtp:Username");
        var password = GetSetting("SMTP_PASSWORD", "Smtp:Password");
        var fromEmail = GetSetting("SMTP_FROM_EMAIL", "Smtp:FromEmail") ?? "reports@egic-demo.local";
        var fromName = GetSetting("SMTP_FROM_NAME", "Smtp:FromName") ?? "EGIC Report Automation";
        var pickupDir = GetSetting("SMTP_PICKUP_DIR", "Smtp:PickupDirectory");

        using var mail = new MailMessage
        {
            From = new MailAddress(fromEmail, fromName, Encoding.UTF8),
            Subject = string.IsNullOrWhiteSpace(subject) ? "Scheduled Report" : subject.Trim(),
            SubjectEncoding = Encoding.UTF8,
            Body = htmlBody,
            BodyEncoding = Encoding.UTF8,
            IsBodyHtml = true
        };

        foreach (var r in recipients)
        {
            mail.To.Add(new MailAddress(r));
        }

        using var attachmentStream = new MemoryStream(attachmentBytes);
        var cleanMediaType = attachmentContentType.Split(';')[0].Trim();
        var attachment = new Attachment(attachmentStream, attachmentFileName, cleanMediaType);
        mail.Attachments.Add(attachment);

        if (string.IsNullOrWhiteSpace(host) && !string.IsNullOrWhiteSpace(pickupDir))
        {
            var fullPickupPath = Path.GetFullPath(pickupDir);
            Directory.CreateDirectory(fullPickupPath);
            using var pickupClient = new SmtpClient
            {
                DeliveryMethod = SmtpDeliveryMethod.SpecifiedPickupDirectory,
                PickupDirectoryLocation = fullPickupPath
            };
            await pickupClient.SendMailAsync(mail, cancellationToken);
            return;
        }

        if (string.IsNullOrWhiteSpace(host))
        {
            throw new InvalidOperationException(
                "SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USERNAME, and SMTP_PASSWORD in .env (for example Mailtrap sandbox credentials).");
        }

        var port = int.TryParse(portStr, out var parsedPort) ? parsedPort : 587;
        var enableSslSetting = GetSetting("SMTP_ENABLE_SSL", "Smtp:EnableSsl");
        var enableSsl = string.IsNullOrWhiteSpace(enableSslSetting)
            ? port != 25
            : !enableSslSetting.Equals("false", StringComparison.OrdinalIgnoreCase);

        using var smtp = new SmtpClient(host, port)
        {
            DeliveryMethod = SmtpDeliveryMethod.Network,
            EnableSsl = enableSsl,
            Timeout = 20000
        };

        if (!string.IsNullOrWhiteSpace(username))
        {
            smtp.UseDefaultCredentials = false;
            smtp.Credentials = new NetworkCredential(username, password ?? string.Empty);
        }

        await smtp.SendMailAsync(mail, cancellationToken);
    }

    private string? GetSetting(string envKey, string configKey)
    {
        var env = Environment.GetEnvironmentVariable(envKey);
        if (!string.IsNullOrWhiteSpace(env))
        {
            return env.Trim();
        }

        var cfg = configuration[configKey] ?? configuration[envKey];
        return string.IsNullOrWhiteSpace(cfg) ? null : cfg.Trim();
    }

    [GeneratedRegex(@"^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")]
    private static partial Regex EmailDomainRegex();
}
