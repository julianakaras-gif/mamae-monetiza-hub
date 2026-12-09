// Visual da marca desperta. compartilhado pelos e-mails de app (igual aos e-mails de autenticação).
export const main = { backgroundColor: '#ffffff', fontFamily: 'Montserrat, Arial, sans-serif' }
export const container = {
  padding: '32px 28px',
  backgroundColor: '#FBF6F3',
  border: '1px solid #F0D9D3',
  borderRadius: '12px',
}
export const brand = {
  color: '#7A2E43',
  fontFamily: 'Cormorant Garamond, Georgia, serif',
  fontSize: '28px',
  fontWeight: 'bold' as const,
  margin: '0 0 24px',
}
export const text = { fontSize: '14px', color: '#3D2A2E', lineHeight: '1.6', margin: '0 0 16px' }
export const strong = { ...text, fontWeight: 'bold' as const, color: '#4F1D2C' }
export const list = { ...text, paddingLeft: '20px' }
export const listItem = { margin: '0 0 8px' }
export const link = { color: '#7A2E43', textDecoration: 'underline' }
export const button = {
  backgroundColor: '#7A2E43',
  color: '#FBF6F3',
  fontSize: '14px',
  fontWeight: 'bold' as const,
  border: '1px solid #7A2E43',
  borderRadius: '8px',
  padding: '12px 20px',
  textDecoration: 'none',
}
export const buttonWrap = { margin: '8px 0 24px' }
