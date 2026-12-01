using server.DTOs;

namespace server.Services
{
    public interface ICommentService
    {
        Task<CommentDto> AddCommentAsync(Guid softwareId, Guid ticketId, CreateCommentDto dto, Guid currentUserId);
        Task<CommentDto> EditCommentAsync(Guid softwareId, Guid ticketId, Guid commentId, UpdateCommentDto dto, Guid currentUserId);
        Task<bool> DeleteOwnCommentAsync(Guid softwareId, Guid ticketId, Guid commentId, Guid currentUserId);
        Task<CommentDto> ToggleReactionAsync(Guid softwareId, Guid ticketId, Guid commentId, ToggleReactionDto dto, Guid currentUserId);
    }
}
