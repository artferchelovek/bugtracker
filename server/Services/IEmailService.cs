namespace server.Services
{
    public interface IEmailService
    {
        Task SendInvitationAsync(string email, string token, CancellationToken cancellationToken);
        Task SendPasswordResetAsync(string email, string token, CancellationToken cancellationToken);
    }
}
