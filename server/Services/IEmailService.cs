namespace server.Services
{
    public interface IEmailService
    {
        Task SendInvitationAsync(string email, string token, CancellationToken cancellationToken);
        Task SendPasswordResetAsync(string email, string token, CancellationToken cancellationToken);
        Task SendTicketNotificationAsync(string email, string projectName, string ticketTitle,
            Guid softwareId, Guid ticketId, bool isAssignment, CancellationToken cancellationToken);
    }
}
