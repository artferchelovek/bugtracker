namespace server.Services
{
    public record GitHubLinkSettings(string ClientId, string ClientSecret, Uri RedirectUri, Uri FrontendUri)
    {
        public const string CallbackPath = "/api/auth/github/callback";

        public static GitHubLinkSettings? FromConfiguration(IConfiguration configuration)
        {
            var clientId = configuration["GITHUB_CLIENT_ID"];
            var clientSecret = configuration["GITHUB_CLIENT_SECRET"];
            var redirectUri = ReadWebUri(configuration["GITHUB_REDIRECT_URI"]);
            if (string.IsNullOrWhiteSpace(clientId) || string.IsNullOrWhiteSpace(clientSecret)
                || redirectUri == null || redirectUri.AbsolutePath != CallbackPath)
            {
                return null;
            }

            var frontend = configuration["FRONTEND_PUBLIC_URL"];
            var frontendUri = string.IsNullOrWhiteSpace(frontend)
                ? new Uri(redirectUri.IsLoopback ? "http://localhost:5173" : redirectUri.GetLeftPart(UriPartial.Authority))
                : ReadWebUri(frontend);

            return frontendUri == null ? null : new GitHubLinkSettings(clientId, clientSecret, redirectUri, frontendUri);
        }

        private static Uri? ReadWebUri(string? value)
        {
            if (Uri.TryCreate(value, UriKind.Absolute, out var uri)
                && (uri.Scheme == Uri.UriSchemeHttps || (uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback))
                && uri.UserInfo.Length == 0 && uri.Query.Length == 0 && uri.Fragment.Length == 0)
            {
                return uri;
            }

            return null;
        }
    }
}
