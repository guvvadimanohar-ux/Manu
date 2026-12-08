export function createCloudflareRateLimiter(binding) {
  return async (req, res, next) => {
    try {
      const ip = req.get('cf-connecting-ip') || req.ip
      const { success } = await binding.limit({ key: ip })
      if (success) {
        next()
        return
      }
      res.status(429).json({
        error: 'Too many messages sent. Please wait a minute before asking again.',
      })
    } catch {
      res.status(503).json({ error: 'Chat is temporarily unavailable. Please try again shortly.' })
    }
  }
}
