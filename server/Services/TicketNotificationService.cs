using Microsoft.EntityFrameworkCore;
using server.Data;
using server.DTOs;
using server.Models;
using server.Models.Enums;

namespace server.Services
{
    public class TicketNotificationService(AppDbContext db, GitHubProjectService github)
    {
        public async Task StageAsync(Ticket ticket, bool opened)
        {
            var recipients = await db.Users
                .Where(u => u.IsActive && u.Id != ticket.ReporterId
                    && (u.Role == UserRole.Tester || u.Role == UserRole.Developer)
                    && (opened || u.Id == ticket.AssigneeId)
                    && db.Softwares.Any(s => s.Id == ticket.SoftwareId
                        && (s.OwnerId == u.Id || s.Members.Any(m => m.Id == u.Id))))
                .Select(u => new { u.Id, u.Email })
                .ToListAsync();

            var now = DateTime.UtcNow;
            db.TicketNotifications.AddRange(recipients.Select(u => new TicketNotification
            {
                TicketId = ticket.Id,
                RecipientId = u.Id,
                IsAssignment = u.Id == ticket.AssigneeId,
                CreatedAt = now,
                NextEmailAttemptAt = string.IsNullOrWhiteSpace(u.Email) ? null : now
            }));
        }

        public async Task<TicketNotificationInboxDto> GetInboxAsync(Guid userId, int offset, int limit, CancellationToken ct)
        {
            var query = GetMemberNotifications(userId);
            var page = await query.OrderByDescending(n => n.CreatedAt).ThenByDescending(n => n.Id)
                .Skip(offset).Take(limit + 1)
                .Select(n => new
                {
                    n.Id,
                    RepositoryId = n.Ticket.Software!.GitHubRepositoryId
                }).ToListAsync(ct);

            var candidates = page.Take(limit).ToList();
            var repositoryIds = candidates.Where(n => n.RepositoryId.HasValue)
                .Select(n => n.RepositoryId!.Value).Distinct().ToArray();
            var repositories = await github.GetVisibleRepositoriesAsync(repositoryIds, userId, ct,
                allowPartialResults: false);
            var visibleRepositoryIds = repositories.Keys.ToArray();
            var candidateIds = candidates.Select(n => n.Id).ToArray();
            var visible = query.Where(n => n.Ticket.Software!.GitHubRepositoryId == null
                || visibleRepositoryIds.Contains(n.Ticket.Software.GitHubRepositoryId.Value));
            var unreadQuery = query.Where(n => n.ReadAt == null);
            var unread = await unreadQuery.GroupBy(_ => 1).Select(group => new
            {
                HasUnchecked = group.Count(n => n.Ticket.Software!.GitHubRepositoryId.HasValue
                    && !repositoryIds.Contains(n.Ticket.Software.GitHubRepositoryId.Value)) > 0,
                VisibleCount = group.Count(n => n.Ticket.Software!.GitHubRepositoryId == null
                    || visibleRepositoryIds.Contains(n.Ticket.Software.GitHubRepositoryId.Value))
            }).SingleOrDefaultAsync(ct);
            var items = await visible.Where(n => candidateIds.Contains(n.Id))
                .OrderByDescending(n => n.CreatedAt).ThenByDescending(n => n.Id)
                .Select(n => new TicketNotificationDto(n.Id, n.TicketId, n.Ticket.SoftwareId, n.Ticket.Title,
                    n.Ticket.Software!.Name, n.IsAssignment ? "ticket_assigned" : "ticket_created",
                    n.CreatedAt, n.ReadAt))
                .ToListAsync(ct);
            int? unreadCount = unread?.HasUnchecked == true ? null : unread?.VisibleCount ?? 0;
            int? nextOffset = page.Count > limit && offset <= int.MaxValue - limit ? offset + limit : null;
            return new TicketNotificationInboxDto(unreadCount, items, nextOffset);
        }

        public async Task<bool> MarkReadAsync(Guid userId, Guid notificationId, CancellationToken ct)
        {
            var now = DateTime.UtcNow;
            return await GetMemberNotifications(userId).Where(n => n.Id == notificationId)
                .ExecuteUpdateAsync(setters => setters.SetProperty(n => n.ReadAt, n => n.ReadAt ?? now), ct) == 1;
        }

        private IQueryable<TicketNotification> GetMemberNotifications(Guid userId)
        {
            return db.TicketNotifications.Where(n => n.RecipientId == userId
                && (n.Ticket.Software!.OwnerId == userId || n.Ticket.Software.Members.Any(m => m.Id == userId)));
        }
    }
}
