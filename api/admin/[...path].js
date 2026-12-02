export default function handler(req, res) {
  return res.status(501).json({
    error: 'The admin panel needs persistent database storage and is available with the local Node server only.',
  })
}
