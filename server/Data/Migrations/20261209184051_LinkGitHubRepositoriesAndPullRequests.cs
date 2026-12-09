using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace server.Data.Migrations
{
    /// <inheritdoc />
    public partial class LinkGitHubRepositoriesAndPullRequests : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<long>(
                name: "GitHubRepositoryId",
                table: "Softwares",
                type: "bigint",
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "GitHubPullRequestAuthorId",
                table: "Fixes",
                type: "bigint",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "GitHubRepositoryId",
                table: "Softwares");

            migrationBuilder.DropColumn(
                name: "GitHubPullRequestAuthorId",
                table: "Fixes");
        }
    }
}
