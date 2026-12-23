using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models.Enums;

namespace server.Services
{
    public class TicketNotificationEmailWorker(IServiceScopeFactory scopeFactory,
        ILogger<TicketNotificationEmailWorker> logger) : BackgroundService
    {
        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            using var timer = new PeriodicTimer(TimeSpan.FromSeconds(10));
            do
            {
                try
                {
                    await DeliverBatchAsync(stoppingToken);
                }
                catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
                {
                    logger.LogWarning(ex, "Не удалось обработать почтовые уведомления о тикетах.");
                }
            } while (await timer.WaitForNextTickAsync(stoppingToken));
        }

        private async Task DeliverBatchAsync(CancellationToken ct)
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var email = scope.ServiceProvider.GetRequiredService<IEmailService>();
            var github = scope.ServiceProvider.GetRequiredService<GitHubProjectService>();
            var now = DateTime.UtcNow;
            var jobs = await db.TicketNotifications.Where(n => n.NextEmailAttemptAt <= now)
                .OrderBy(n => n.NextEmailAttemptAt).Take(25)
                .Select(n => new { n.Id, n.NextEmailAttemptAt, n.EmailAttempts })
                .ToListAsync(ct);

            foreach (var job in jobs)
            {
                var lease = DateTime.UtcNow.AddMinutes(5);
                var record = db.TicketNotifications.Where(n => n.Id == job.Id);
                var claimed = await record.Where(n => n.NextEmailAttemptAt == job.NextEmailAttemptAt)
                    .ExecuteUpdateAsync(s => s.SetProperty(n => n.NextEmailAttemptAt, lease), ct);
                if (claimed != 1)
                    continue;

                DateTime? nextAttempt = null;
                try
                {
                    var delivery = await record.Select(n => new
                    {
                        n.RecipientId,
                        n.TicketId,
                        n.IsAssignment,
                        n.Ticket.Title,
                        n.Ticket.SoftwareId,
                        ProjectName = n.Ticket.Software!.Name,
                        RepositoryId = n.Ticket.Software.GitHubRepositoryId,
                        Email = db.Users.Where(u => u.Id == n.RecipientId && u.IsActive
                            && (u.Role == UserRole.Tester || u.Role == UserRole.Developer)
                            && (n.Ticket.Software.OwnerId == u.Id || n.Ticket.Software.Members.Any(m => m.Id == u.Id)))
                            .Select(u => u.Email).SingleOrDefault()
                    }).SingleOrDefaultAsync(ct);

                    if (delivery != null && !string.IsNullOrWhiteSpace(delivery.Email)
                        && (!delivery.RepositoryId.HasValue
                            || await github.GetVisibleRepositoryAsync(delivery.RepositoryId.Value, delivery.RecipientId, ct) != null))
                    {
                        await email.SendTicketNotificationAsync(delivery.Email, delivery.ProjectName, delivery.Title,
                            delivery.SoftwareId, delivery.TicketId, delivery.IsAssignment, ct);
                    }
                }
                catch (Exception ex) when (!ct.IsCancellationRequested)
                {
                    var delay = Math.Min(60, 1 << Math.Min(job.EmailAttempts, 6));
                    nextAttempt = DateTime.UtcNow.AddMinutes(delay);
                    logger.LogWarning("Ошибка отправки уведомления {NotificationId}. Тип ошибки: {ErrorType}.",
                        job.Id, ex.GetType().Name);
                }

                await record.Where(n => n.NextEmailAttemptAt == lease)
                    .ExecuteUpdateAsync(s => s.SetProperty(n => n.NextEmailAttemptAt, nextAttempt)
                        .SetProperty(n => n.EmailAttempts, job.EmailAttempts + 1), ct);
            }
        }
    }
}
