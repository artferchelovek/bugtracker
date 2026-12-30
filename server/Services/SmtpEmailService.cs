using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;
using Microsoft.AspNetCore.WebUtilities;

namespace server.Services
{
    public class SmtpEmailService : IEmailService
    {
        private readonly IConfiguration _configuration;

        public SmtpEmailService(IConfiguration configuration)
        {
            _configuration = configuration;
        }

        public Task SendInvitationAsync(string email, string token, CancellationToken cancellationToken)
        {
            var link = BuildLink("/registration", token);
            const string text = "Перейдите по ссылке, чтобы заполнить профиль и задать пароль.";
            return SendAsync(email, "Приглашение в BugTracker",
                $"{text}\n\n{link}",
                BuildHtml("Приглашение в BugTracker", text, "Заполнить профиль", link),
                cancellationToken);
        }

        public Task SendPasswordResetAsync(string email, string token, CancellationToken cancellationToken)
        {
            var link = BuildLink("/reset-password", token);
            const string text = "Перейдите по ссылке, чтобы задать новый пароль.";
            const string note = "Если вы не запрашивали сброс пароля, проигнорируйте это письмо.";
            return SendAsync(email, "Сброс пароля в BugTracker",
                $"{text}\n\n{link}\n\n{note}",
                BuildHtml("Сброс пароля в BugTracker", text, "Установить новый пароль", link, note),
                cancellationToken);
        }

        public Task SendTicketNotificationAsync(string email, string projectName, string ticketTitle,
            Guid softwareId, Guid ticketId, bool isAssignment, CancellationToken cancellationToken)
        {
            var subject = isAssignment ? "Вам назначен тикет" : "Создан новый тикет";
            var text = $"{projectName} — {ticketTitle}";
            var link = BuildFrontendUrl($"/tickets/{softwareId}/{ticketId}");
            return SendAsync(email, subject, $"{text}\n\n{link}",
                BuildHtml(subject, text, "Открыть тикет", link), cancellationToken);
        }

        private static string BuildHtml(string title, string text, string button, string link, string? note = null)
        {
            var safeLink = WebUtility.HtmlEncode(link);
            var noteHtml = note == null ? string.Empty :
                $"""<p style="margin:20px 0 0;padding:12px 16px;border-radius:5px;background-color:#f2f3fa;color:#43474e;font-size:14px;line-height:20px">{WebUtility.HtmlEncode(note)}</p>""";

            return $"""
                <!doctype html>
                <html lang="ru">
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1">
                  <title>{WebUtility.HtmlEncode(title)}</title>
                </head>
                <body style="margin:0;background-color:#f9f9ff;color:#191c20;font-family:Inter,Arial,sans-serif">
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f9f9ff">
                    <tr>
                      <td align="center" style="padding:32px 16px">
                        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e0e2ec;border-radius:5px">
                          <tr>
                            <td style="padding:16px 24px;background-color:#d5e3ff;color:#254777;border-radius:5px 5px 0 0;font-size:20px;line-height:28px;font-weight:700">
                              BugTracker
                            </td>
                          </tr>
                          <tr>
                            <td style="padding:24px">
                              <h1 style="margin:0 0 12px;font-size:24px;line-height:32px;font-weight:700">{WebUtility.HtmlEncode(title)}</h1>
                              <p style="margin:0 0 20px;color:#43474e;font-size:16px;line-height:24px">{WebUtility.HtmlEncode(text)}</p>
                              <p style="margin:0 0 16px">
                                <a href="{safeLink}" style="display:inline-block;padding:10px 20px;background-color:#3f5f90;color:#ffffff;border-radius:16px;font-size:14px;line-height:20px;font-weight:700;text-decoration:none">
                                  {WebUtility.HtmlEncode(button)}
                                </a>
                              </p>
                              <p style="margin:0;color:#43474e;font-size:14px;line-height:20px">
                                Если кнопка не открывается, воспользуйтесь <a href="{safeLink}" style="color:#3f5f90;text-decoration:underline">прямой ссылкой</a>.
                              </p>
                              {noteHtml}
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </body>
                </html>
                """;
        }

        private string BuildLink(string path, string token)
        {
            return QueryHelpers.AddQueryString(BuildFrontendUrl(path), "token", token);
        }

        private string BuildFrontendUrl(string path)
        {
            var publicUrl = _configuration["FRONTEND_PUBLIC_URL"];
            if (!Uri.TryCreate(publicUrl, UriKind.Absolute, out var uri)
                || (uri.Scheme != Uri.UriSchemeHttps && !(uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback))
                || uri.UserInfo.Length > 0 || uri.Query.Length > 0 || uri.Fragment.Length > 0)
            {
                throw new InvalidOperationException("FRONTEND_PUBLIC_URL must be an HTTPS URL or a local HTTP URL.");
            }

            return uri.AbsoluteUri.TrimEnd('/') + path;
        }

        private async Task SendAsync(string email, string subject, string text, string html, CancellationToken cancellationToken)
        {
            var host = _configuration["SMTP_HOST"];
            var from = _configuration["SMTP_FROM"];
            if (string.IsNullOrWhiteSpace(host) || !MailAddress.TryCreate(from, out var sender)
                || !int.TryParse(_configuration["SMTP_PORT"], out var port) || port is < 1 or > 65535
                || !bool.TryParse(_configuration["SMTP_SECURE"], out var secure))
            {
                throw new InvalidOperationException("SMTP configuration is missing or invalid.");
            }

            using var message = new MailMessage
            {
                From = sender,
                Subject = subject,
                SubjectEncoding = Encoding.UTF8
            };
            message.To.Add(new MailAddress(email));
            message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(text, Encoding.UTF8, MediaTypeNames.Text.Plain));
            message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(html, Encoding.UTF8, MediaTypeNames.Text.Html));

            using var smtp = new SmtpClient(host, port) { EnableSsl = secure };
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromSeconds(15));
            await smtp.SendMailAsync(message, timeout.Token);
        }
    }
}
