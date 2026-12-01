using server.Models;

namespace server.Repositories
{
    public interface ICommentRepository
    {
        Task<TeamMember?> GetTeamMemberByIdAsync(Guid userId);
        Task<Ticket?> GetTicketInSoftwareAsync(Guid ticketId, Guid softwareId);
        Task<Comment?> GetByIdInTicketAsync(Guid commentId, Guid ticketId, Guid softwareId);
        void Add(Comment comment);
        void Remove(Comment comment);
        Task SaveChangesAsync();
    }
}
