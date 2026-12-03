using server.DTOs;
using server.Models;
using server.Models.Enums;
using server.Repositories;

namespace server.Services
{
    public class CommentService : ICommentService
    {
        private readonly ICommentRepository _repository;

        public CommentService(ICommentRepository repository)
        {
            _repository = repository;
        }

        public async Task<CommentDto> AddCommentAsync(Guid softwareId, Guid ticketId, CreateCommentDto dto, Guid currentUserId)
        {
            var member = await GetRequiredActiveMemberAsync(currentUserId);
            var ticket = await _repository.GetTicketInSoftwareAsync(ticketId, softwareId);
            if (ticket == null || (ticket.Status == TicketStatus.DRAFT && ticket.ReporterId != currentUserId))
            {
                throw new KeyNotFoundException("Тикет не найден в выбранном проекте.");
            }

            var text = ValidateRequiredText(dto.Text, "Текст комментария обязателен.");

            var comment = new Comment
            {
                Id = Guid.NewGuid(),
                TicketId = ticket.Id,
                AuthorId = member.Id,
                Author = member,
                Text = text,
                CreatedAt = DateTime.UtcNow
            };

            _repository.Add(comment);
            await _repository.SaveChangesAsync();

            return ToDto(comment, member);
        }

        public async Task<CommentDto> EditCommentAsync(Guid softwareId, Guid ticketId, Guid commentId, UpdateCommentDto dto, Guid currentUserId)
        {
            var member = await GetRequiredActiveMemberAsync(currentUserId);
            var comment = await GetRequiredCommentAsync(commentId, ticketId, softwareId, currentUserId);

            if (comment.AuthorId != member.Id)
            {
                throw new UnauthorizedAccessException("Редактировать можно только собственный комментарий.");
            }

            var text = ValidateRequiredText(dto.Text, "Текст комментария обязателен.");

            comment.Text = text;
            comment.UpdatedAt = DateTime.UtcNow;
            await _repository.SaveChangesAsync();

            return ToDto(comment);
        }

        public async Task<bool> DeleteOwnCommentAsync(Guid softwareId, Guid ticketId, Guid commentId, Guid currentUserId)
        {
            var member = await GetRequiredActiveMemberAsync(currentUserId);
            var comment = await _repository.GetByIdInTicketAsync(commentId, ticketId, softwareId);
            if (comment == null || (comment.Ticket != null && comment.Ticket.Status == TicketStatus.DRAFT && comment.Ticket.ReporterId != currentUserId))
            {
                return false;
            }

            if (comment.AuthorId != member.Id)
            {
                throw new UnauthorizedAccessException("Удалить можно только собственный комментарий.");
            }

            _repository.Remove(comment);
            await _repository.SaveChangesAsync();
            return true;
        }

        public async Task<CommentDto> ToggleReactionAsync(Guid softwareId, Guid ticketId, Guid commentId, ToggleReactionDto dto, Guid currentUserId)
        {
            await GetRequiredActiveMemberAsync(currentUserId);
            var comment = await GetRequiredCommentAsync(commentId, ticketId, softwareId, currentUserId);

            var emoji = ValidateRequiredText(dto.Emoji, "Эмодзи реакции обязательно.");
            if (emoji.Length > 50)
            {
                throw new ArgumentException("Эмодзи не может превышать 50 символов.");
            }

            var reactions = new Dictionary<string, int>(comment.Reactions);
            reactions.TryGetValue(emoji, out var currentCount);

            if (dto.Remove == true)
            {
                if (currentCount > 1)
                {
                    reactions[emoji] = currentCount - 1;
                }
                else
                {
                    reactions.Remove(emoji);
                }
            }
            else if (dto.Remove == false)
            {
                reactions[emoji] = currentCount + 1;
            }
            else
            {
                if (currentCount > 1)
                {
                    reactions[emoji] = currentCount - 1;
                }
                else if (currentCount == 1)
                {
                    reactions.Remove(emoji);
                }
                else
                {
                    reactions[emoji] = 1;
                }
            }

            comment.Reactions = reactions;
            await _repository.SaveChangesAsync();

            return ToDto(comment);
        }

        private async Task<TeamMember> GetRequiredActiveMemberAsync(Guid userId)
        {
            var member = await _repository.GetTeamMemberByIdAsync(userId);
            if (member == null || !member.IsActive)
            {
                throw new UnauthorizedAccessException("Пользователь не найден или деактивирован.");
            }

            return member;
        }

        private async Task<Comment> GetRequiredCommentAsync(Guid commentId, Guid ticketId, Guid softwareId, Guid currentUserId)
        {
            var comment = await _repository.GetByIdInTicketAsync(commentId, ticketId, softwareId);
            if (comment == null || (comment.Ticket != null && comment.Ticket.Status == TicketStatus.DRAFT && comment.Ticket.ReporterId != currentUserId))
            {
                throw new KeyNotFoundException("Комментарий не найден в указанном тикете.");
            }

            return comment;
        }

        private static string ValidateRequiredText(string? value, string errorMessage)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                throw new ArgumentException(errorMessage);
            }

            return value.Trim();
        }

        private static CommentDto ToDto(Comment comment, TeamMember? authorOverride = null)
        {
            var author = authorOverride ?? comment.Author;
            return new CommentDto
            {
                Id = comment.Id,
                TicketId = comment.TicketId,
                AuthorId = comment.AuthorId,
                AuthorName = author?.FullName ?? string.Empty,
                AuthorRole = author is Tester ? nameof(Tester) : author is Developer ? nameof(Developer) : string.Empty,
                Text = comment.Text,
                Reactions = new Dictionary<string, int>(comment.Reactions),
                CreatedAt = comment.CreatedAt,
                UpdatedAt = comment.UpdatedAt
            };
        }
    }
}
