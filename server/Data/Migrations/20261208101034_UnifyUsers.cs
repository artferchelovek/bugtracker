using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace server.Data.Migrations
{
    public partial class UnifyUsers : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Attachments_TeamMembers_UploadedById",
                table: "Attachments");

            migrationBuilder.DropForeignKey(
                name: "FK_Comments_TeamMembers_AuthorId",
                table: "Comments");

            migrationBuilder.DropForeignKey(
                name: "FK_Fixes_TeamMembers_DeveloperId",
                table: "Fixes");

            migrationBuilder.DropForeignKey(
                name: "FK_Softwares_TeamMembers_OwnerId",
                table: "Softwares");

            migrationBuilder.DropForeignKey(
                name: "FK_SoftwareTeamMember_TeamMembers_MembersId",
                table: "SoftwareTeamMember");

            migrationBuilder.DropForeignKey(
                name: "FK_TicketHistories_TeamMembers_ChangedById",
                table: "TicketHistories");

            migrationBuilder.DropForeignKey(
                name: "FK_Tickets_TeamMembers_AssigneeId",
                table: "Tickets");

            migrationBuilder.DropForeignKey(
                name: "FK_Tickets_TeamMembers_ReporterId",
                table: "Tickets");

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    FullName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Login = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    PasswordHash = table.Column<string>(type: "text", nullable: false),
                    Position = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    Email = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    RegisteredById = table.Column<Guid>(type: "uuid", nullable: true),
                    Role = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Users_Users_RegisteredById",
                        column: x => x.RegisteredById,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.Sql("""
                INSERT INTO "Users" ("Id", "FullName", "Login", "PasswordHash", "Position", "Email", "IsActive", "Role")
                SELECT "Id", 'Administrator', "Login", "PasswordHash", 'System Administrator', "Email", TRUE, 'Admin'
                FROM "Administrators";

                INSERT INTO "Users" ("Id", "FullName", "Login", "PasswordHash", "Position", "Email", "IsActive", "RegisteredById", "Role")
                SELECT "Id", "FullName", "Login", "PasswordHash", "Position", "Email", "IsActive", "RegisteredById", "Role"
                FROM "TeamMembers";

                CREATE UNIQUE INDEX "IX_Users_Login_Lower" ON "Users" (LOWER("Login"));
                """);

            migrationBuilder.DropTable(
                name: "TeamMembers");

            migrationBuilder.DropTable(
                name: "Administrators");

            migrationBuilder.CreateIndex(
                name: "IX_Users_Email",
                table: "Users",
                column: "Email");

            migrationBuilder.CreateIndex(
                name: "IX_Users_Login",
                table: "Users",
                column: "Login",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Users_RegisteredById",
                table: "Users",
                column: "RegisteredById");

            migrationBuilder.AddForeignKey(
                name: "FK_Attachments_Users_UploadedById",
                table: "Attachments",
                column: "UploadedById",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_Comments_Users_AuthorId",
                table: "Comments",
                column: "AuthorId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Fixes_Users_DeveloperId",
                table: "Fixes",
                column: "DeveloperId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Softwares_Users_OwnerId",
                table: "Softwares",
                column: "OwnerId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SoftwareTeamMember_Users_MembersId",
                table: "SoftwareTeamMember",
                column: "MembersId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_TicketHistories_Users_ChangedById",
                table: "TicketHistories",
                column: "ChangedById",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_Tickets_Users_AssigneeId",
                table: "Tickets",
                column: "AssigneeId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_Tickets_Users_ReporterId",
                table: "Tickets",
                column: "ReporterId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Attachments_Users_UploadedById",
                table: "Attachments");

            migrationBuilder.DropForeignKey(
                name: "FK_Comments_Users_AuthorId",
                table: "Comments");

            migrationBuilder.DropForeignKey(
                name: "FK_Fixes_Users_DeveloperId",
                table: "Fixes");

            migrationBuilder.DropForeignKey(
                name: "FK_Softwares_Users_OwnerId",
                table: "Softwares");

            migrationBuilder.DropForeignKey(
                name: "FK_SoftwareTeamMember_Users_MembersId",
                table: "SoftwareTeamMember");

            migrationBuilder.DropForeignKey(
                name: "FK_TicketHistories_Users_ChangedById",
                table: "TicketHistories");

            migrationBuilder.DropForeignKey(
                name: "FK_Tickets_Users_AssigneeId",
                table: "Tickets");

            migrationBuilder.DropForeignKey(
                name: "FK_Tickets_Users_ReporterId",
                table: "Tickets");

            migrationBuilder.CreateTable(
                name: "Administrators",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Email = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Login = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    PasswordHash = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Administrators", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TeamMembers",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    RegisteredById = table.Column<Guid>(type: "uuid", nullable: false),
                    Email = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    FullName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    Login = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    PasswordHash = table.Column<string>(type: "text", nullable: false),
                    Position = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    Role = table.Column<string>(type: "character varying(13)", maxLength: 13, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TeamMembers", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TeamMembers_Administrators_RegisteredById",
                        column: x => x.RegisteredById,
                        principalTable: "Administrators",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.Sql("""
                INSERT INTO "Administrators" ("Id", "Email", "Login", "PasswordHash")
                SELECT "Id", "Email", "Login", "PasswordHash" FROM "Users" WHERE "Role" = 'Admin';

                INSERT INTO "TeamMembers" ("Id", "RegisteredById", "Email", "FullName", "IsActive", "Login", "PasswordHash", "Position", "Role")
                SELECT "Id", "RegisteredById", "Email", "FullName", "IsActive", "Login", "PasswordHash", "Position", "Role"
                FROM "Users" WHERE "Role" <> 'Admin';
                """);

            migrationBuilder.DropTable(
                name: "Users");

            migrationBuilder.CreateIndex(
                name: "IX_Administrators_Login",
                table: "Administrators",
                column: "Login",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TeamMembers_Email",
                table: "TeamMembers",
                column: "Email");

            migrationBuilder.CreateIndex(
                name: "IX_TeamMembers_Login",
                table: "TeamMembers",
                column: "Login",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TeamMembers_RegisteredById",
                table: "TeamMembers",
                column: "RegisteredById");

            migrationBuilder.AddForeignKey(
                name: "FK_Attachments_TeamMembers_UploadedById",
                table: "Attachments",
                column: "UploadedById",
                principalTable: "TeamMembers",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_Comments_TeamMembers_AuthorId",
                table: "Comments",
                column: "AuthorId",
                principalTable: "TeamMembers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Fixes_TeamMembers_DeveloperId",
                table: "Fixes",
                column: "DeveloperId",
                principalTable: "TeamMembers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Softwares_TeamMembers_OwnerId",
                table: "Softwares",
                column: "OwnerId",
                principalTable: "TeamMembers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SoftwareTeamMember_TeamMembers_MembersId",
                table: "SoftwareTeamMember",
                column: "MembersId",
                principalTable: "TeamMembers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_TicketHistories_TeamMembers_ChangedById",
                table: "TicketHistories",
                column: "ChangedById",
                principalTable: "TeamMembers",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_Tickets_TeamMembers_AssigneeId",
                table: "Tickets",
                column: "AssigneeId",
                principalTable: "TeamMembers",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_Tickets_TeamMembers_ReporterId",
                table: "Tickets",
                column: "ReporterId",
                principalTable: "TeamMembers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }
    }
}
