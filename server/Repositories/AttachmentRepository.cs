using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;

namespace server.Repositories
{
    public class AttachmentRepository : IAttachmentRepository
    {
        private readonly AppDbContext _context;

        public AttachmentRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<TeamMember?> GetTeamMemberByIdAsync(Guid userId)
        {
            return await _context.TeamMembers.FirstOrDefaultAsync(m => m.Id == userId);
        }

        public async Task<Ticket?> GetTicketInSoftwareAsync(Guid ticketId, Guid softwareId)
        {
            return await _context.Tickets
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.Id == ticketId && t.SoftwareId == softwareId);
        }

        public async Task<List<Attachment>> GetByTicketIdAsync(Guid ticketId, Guid softwareId)
        {
            return await _context.Attachments
                .AsNoTracking()
                .Include(a => a.UploadedBy)
                .Where(a => a.TicketId == ticketId && a.Ticket != null && a.Ticket.SoftwareId == softwareId)
                .OrderByDescending(a => a.UploadedAt)
                .ToListAsync();
        }

        public async Task<Attachment?> GetByIdInTicketAsync(Guid attachmentId, Guid ticketId, Guid softwareId)
        {
            return await _context.Attachments
                .Include(a => a.UploadedBy)
                .Include(a => a.Ticket)
                .FirstOrDefaultAsync(a =>
                    a.Id == attachmentId &&
                    a.TicketId == ticketId &&
                    a.Ticket != null &&
                    a.Ticket.SoftwareId == softwareId);
        }

        public void AddRange(IEnumerable<Attachment> attachments)
        {
            _context.Attachments.AddRange(attachments);
        }

        public void Remove(Attachment attachment)
        {
            _context.Attachments.Remove(attachment);
        }

        public async Task SaveChangesAsync()
        {
            await _context.SaveChangesAsync();
        }
    }
}
