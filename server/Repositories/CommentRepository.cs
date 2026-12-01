using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;

namespace server.Repositories
{
    public class CommentRepository : ICommentRepository
    {
        private readonly AppDbContext _context;

        public CommentRepository(AppDbContext context)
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

        public async Task<Comment?> GetByIdInTicketAsync(Guid commentId, Guid ticketId, Guid softwareId)
        {
            return await _context.Comments
                .Include(c => c.Author)
                .Include(c => c.Ticket)
                .FirstOrDefaultAsync(c =>
                    c.Id == commentId &&
                    c.TicketId == ticketId &&
                    c.Ticket != null &&
                    c.Ticket.SoftwareId == softwareId);
        }

        public void Add(Comment comment)
        {
            _context.Comments.Add(comment);
        }

        public void Remove(Comment comment)
        {
            _context.Comments.Remove(comment);
        }

        public async Task SaveChangesAsync()
        {
            await _context.SaveChangesAsync();
        }
    }
}
