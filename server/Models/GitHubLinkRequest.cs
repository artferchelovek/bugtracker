namespace server.Models
{
    public class GitHubLinkRequest
    {
        public Guid UserId { get; set; }
        public string StateHash { get; set; } = string.Empty;
        public string BrowserHash { get; set; } = string.Empty;
        public string SessionStamp { get; set; } = string.Empty;
        public string CodeVerifier { get; set; } = string.Empty;
        public DateTime ExpiresAt { get; set; }
    }
}
