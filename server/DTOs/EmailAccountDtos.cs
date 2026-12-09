using System.ComponentModel.DataAnnotations;

namespace server.DTOs
{
    public class CreateInvitationDto
    {
        [Required, EmailAddress, MaxLength(200)]
        public string Email { get; set; } = string.Empty;

        [Required, MaxLength(20)]
        public string Role { get; set; } = string.Empty;
    }

    public class CompleteRegistrationDto
    {
        [Required, MaxLength(100)]
        public string FirstName { get; set; } = string.Empty;

        [Required, MaxLength(100)]
        public string LastName { get; set; } = string.Empty;

        [Required, MaxLength(100)]
        public string Login { get; set; } = string.Empty;

        [Required, MaxLength(150)]
        public string Position { get; set; } = string.Empty;

        [Required, MinLength(6), MaxLength(72)]
        public string Password { get; set; } = string.Empty;

        [Required, MaxLength(128)]
        public string Token { get; set; } = string.Empty;
    }

    public class ForgotPasswordDto
    {
        [Required, EmailAddress, MaxLength(200)]
        public string Email { get; set; } = string.Empty;
    }

    public class ResetPasswordDto
    {
        [Required, MinLength(6), MaxLength(72)]
        public string Password { get; set; } = string.Empty;

        [Required, MaxLength(128)]
        public string Token { get; set; } = string.Empty;
    }
}
