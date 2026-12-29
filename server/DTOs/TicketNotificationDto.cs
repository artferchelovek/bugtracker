namespace server.DTOs
{
    public record TicketNotificationDto(Guid Id, Guid TicketId, Guid SoftwareId, string TicketTitle,
        string ProjectName, string Type, DateTime CreatedAt, DateTime? ReadAt);

    public record TicketNotificationInboxDto(int? UnreadCount, List<TicketNotificationDto> Items, int? NextOffset);
}
