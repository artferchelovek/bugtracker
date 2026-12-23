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
            var projects = await query.Select(n => new
            {
                Id = n.Ticket.SoftwareId,
                RepositoryId = n.Ticket.Software!.GitHubRepositoryId
            }).Distinct().ToListAsync(ct);
            var repositories = await github.GetVisibleRepositoriesAsync(
                projects.Where(p => p.RepositoryId.HasValue).Select(p => p.RepositoryId!.Value), userId, ct);
            var visibleIds = projects.Where(p => !p.RepositoryId.HasValue || repositories.ContainsKey(p.RepositoryId.Value))
                .Select(p => p.Id).ToArray();
            query = query.Where(n => visibleIds.Contains(n.Ticket.SoftwareId));

            var unread = await query.CountAsync(n => n.ReadAt == null, ct);
            var items = await query.OrderByDescending(n => n.CreatedAt).ThenByDescending(n => n.Id)
                .Skip(offset).Take(limit)
                .Select(n => new TicketNotificationDto(n.Id, n.TicketId, n.Ticket.SoftwareId, n.Ticket.Title,
                    n.Ticket.Software!.Name, n.IsAssignment ? "ticket_assigned" : "ticket_created",
                    n.CreatedAt, n.ReadAt))
                .ToListAsync(ct);
            return new TicketNotificationInboxDto(unread, items);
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
