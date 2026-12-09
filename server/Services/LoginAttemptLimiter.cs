using System.Threading.RateLimiting;

namespace server.Services
{
    public sealed class LoginAttemptLimiter : IDisposable
    {
        private readonly PartitionedRateLimiter<string> _limiter = PartitionedRateLimiter.Create<string, string>(login =>
            RateLimitPartition.GetSlidingWindowLimiter(login, _ => new SlidingWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(1),
                SegmentsPerWindow = 6
            }));

        public RateLimitLease Acquire(string login) => _limiter.AttemptAcquire(login.Trim().ToLowerInvariant());

        public void Dispose() => _limiter.Dispose();
    }
}
