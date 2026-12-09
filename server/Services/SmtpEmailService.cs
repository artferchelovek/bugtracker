using System.Net.Mail;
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
            return SendAsync(email, "Приглашение в BugTracker",
                $"Перейдите по ссылке, чтобы заполнить профиль и задать пароль:\n\n{link}",
                cancellationToken);
        }

        public Task SendPasswordResetAsync(string email, string token, CancellationToken cancellationToken)
        {
            var link = BuildLink("/reset-password", token);
            return SendAsync(email, "Сброс пароля в BugTracker",
                $"Перейдите по ссылке, чтобы задать новый пароль:\n\n{link}\n\nЕсли вы не запрашивали сброс пароля, проигнорируйте это письмо.",
                cancellationToken);
        }

        private string BuildLink(string path, string token)
        {
            var publicUrl = _configuration["FRONTEND_PUBLIC_URL"];
            if (!Uri.TryCreate(publicUrl, UriKind.Absolute, out var uri)
                || (uri.Scheme != Uri.UriSchemeHttps && !(uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback))
                || uri.UserInfo.Length > 0 || uri.Query.Length > 0 || uri.Fragment.Length > 0)
            {
                throw new InvalidOperationException("FRONTEND_PUBLIC_URL must be an HTTPS URL or a local HTTP URL.");
            }

            return QueryHelpers.AddQueryString(uri.AbsoluteUri.TrimEnd('/') + path, "token", token);
        }

        private async Task SendAsync(string email, string subject, string body, CancellationToken cancellationToken)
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
                Body = body
            };
            message.To.Add(new MailAddress(email));

            using var smtp = new SmtpClient(host, port) { EnableSsl = secure };
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromSeconds(15));
            await smtp.SendMailAsync(message, timeout.Token);
        }
    }
}
