import apiClient from '../../../services/apiClient';

export const authApi = {
  login: async (username, password) => {
    return apiClient.post('/api/auth/login', { username, password })
  },

  register: async (payload) => {
    return apiClient.post('/api/auth/register', payload)
  },

  forgotPassword: async (email, date_of_birth) => {
    return apiClient.post('/api/auth/forgot-password', { email, date_of_birth })
  },

  resetPassword: async (token, new_password) => {
    return apiClient.post('/api/auth/reset-password', { token, new_password })
  },

  resetPasswordPayload: async (payload) => {
    return apiClient.post('/api/auth/reset-password', payload)
  },

  verifyEmail: async (token) => {
    return apiClient.post('/api/auth/verify-email', { token })
  },

  verifyOtp: async (email, otp) => {
    return apiClient.post('/api/auth/verify-otp', { email, otp })
  },

  resendVerification: async (email) => {
    return apiClient.post('/api/auth/resend-verification', { email })
  },

  logout: async () => {
    return apiClient.post('/api/auth/logout', {})
  },

  getCurrentUser: async () => {
    try {
      return await apiClient.get('/api/auth/current-user')
    } catch {
      return { authenticated: false }
    }
  },
}
