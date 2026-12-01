using System.ComponentModel.DataAnnotations;

namespace server.DTOs
{
    public class CreateCommentDto
    {
        [Required(ErrorMessage = "Текст комментария обязателен.")]
        [MaxLength(4000, ErrorMessage = "Комментарий не может превышать 4000 символов.")]
        public string Text { get; set; } = string.Empty;
    }

    public class UpdateCommentDto
    {
        [Required(ErrorMessage = "Текст комментария обязателен.")]
        [MaxLength(4000, ErrorMessage = "Комментарий не может превышать 4000 символов.")]
        public string Text { get; set; } = string.Empty;
    }

    public class ToggleReactionDto
    {
        [Required(ErrorMessage = "Эмодзи реакции обязательно.")]
        [MaxLength(50, ErrorMessage = "Эмодзи не может превышать 50 символов.")]
        public string Emoji { get; set; } = string.Empty;

        public bool? Remove { get; set; }
    }
}
