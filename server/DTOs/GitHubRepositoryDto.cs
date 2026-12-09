using System.Text.Json.Serialization;

namespace server.DTOs
{
    public record GitHubRepositoryDto(
        long Id,
        string Name,
        [property: JsonPropertyName("full_name")] string FullName,
        [property: JsonPropertyName("html_url")] string HtmlUrl,
        [property: JsonPropertyName("private")] bool IsPrivate,
        string? Visibility);
}
