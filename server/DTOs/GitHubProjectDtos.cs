using System.Text.Json.Serialization;

namespace server.DTOs
{
    public record GitHubRepositorySelectionDto(long RepositoryId);
    public record GitHubProjectPreviewDto(GitHubRepositoryDto Repository, string TechStack);
    public record GitHubPullRequestDto(
        int Number,
        string Title,
        [property: JsonPropertyName("html_url")] string HtmlUrl,
        string State,
        GitHubPullRequestUserDto? User,
        GitHubPullRequestBaseDto? Base);
    public record GitHubPullRequestUserDto(long Id, string Login);
    public record GitHubPullRequestBaseDto(GitHubRepositoryDto? Repo);
    public record AttachedGitHubPullRequestDto(Guid TicketId, Guid FixId, string Url);
}
