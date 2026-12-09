using server.DTOs;

namespace server.Services
{
    public interface ITicketService
    {
        Task<List<TicketListItemDto>> GetTicketsAsync(Guid softwareId, Guid currentUserId, TicketFilterDto filter);
        Task<TicketSummaryDto> GetSummaryAsync(Guid softwareId, Guid currentUserId);
        Task<TicketDetailsDto?> GetTicketByIdAsync(Guid softwareId, Guid ticketId, Guid currentUserId);
        Task<TicketDetailsDto> CreateTicketAsync(Guid softwareId, CreateTicketDto dto, Guid currentUserId);
        Task<TicketDetailsDto> PublishTicketAsync(Guid softwareId, Guid ticketId, Guid currentUserId);
        Task<TicketDetailsDto> UpdateTicketAsync(Guid softwareId, Guid ticketId, UpdateTicketDto dto, Guid currentUserId);
        Task<bool> DeleteTicketAsync(Guid softwareId, Guid ticketId, Guid currentUserId);
        Task<TicketDetailsDto> TakeTicketInWorkAsync(Guid softwareId, Guid ticketId, Guid currentUserId);
        Task<TicketDetailsDto> SubmitFixAsync(Guid softwareId, Guid ticketId, SubmitFixDto dto, Guid currentUserId, CancellationToken ct = default);
        Task<TicketDetailsDto> RejectTicketAsync(Guid softwareId, Guid ticketId, RejectTicketDto dto, Guid currentUserId);
        Task<TicketDetailsDto> CloseTicketAsync(Guid softwareId, Guid ticketId, CloseTicketDto dto, Guid currentUserId);
        Task<TicketDetailsDto> ReturnToWorkAsync(Guid softwareId, Guid ticketId, TicketReasonDto dto, Guid currentUserId);
        Task<TicketDetailsDto> AcceptRejectionAsync(Guid softwareId, Guid ticketId, Guid currentUserId);
        Task<TicketDetailsDto> ReopenTicketAsync(Guid softwareId, Guid ticketId, TicketReasonDto dto, Guid currentUserId);
    }
}
