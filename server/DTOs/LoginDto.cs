using System.ComponentModel.DataAnnotations;

namespace server.DTOs
{
    public class LoginDto
    {
        [Required]
        [MaxLength(100)]
        public string Login { get; set; } = string.Empty;

        [Required]
        public string Password { get; set; } = string.Empty;
    }
}
