using System.ComponentModel.DataAnnotations;

namespace server.DTOs
{
    public class UpdateUserDto
    {
        [MinLength(3)]
        [MaxLength(100)]
        public string? Login { get; set; }

        [MinLength(2)]
        [MaxLength(200)]
        public string? FullName { get; set; }

        [EmailAddress]
        [MaxLength(200)]
        public string? Email { get; set; }

        [MaxLength(150)]
        public string? Position { get; set; }
    }
}
