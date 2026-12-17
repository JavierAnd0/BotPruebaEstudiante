import apiClient from '../../../shared/api/client';

export const superadminApi = {
  // Colegios
  getSchools:          ()           => apiClient.get('/schools'),
  getSchool:           (id)         => apiClient.get(`/schools/${id}`),
  createSchool:        (data)       => apiClient.post('/schools', data),
  updateSubscription:  (id, data)   => apiClient.put(`/schools/${id}/subscription`, data),
  updateModules:       (id, modules) => apiClient.put(`/schools/${id}/modules`, { modules }),

  // Crear usuario administrador para un colegio
  createAdmin:         (data)       => apiClient.post('/auth/register-user', data),

  // Credenciales de acceso de estudiantes (requiere módulo de Notas)
  getStudentCredentials: (id)            => apiClient.get(`/schools/${id}/student-credentials`),
  resetStudentPassword:  (id, studentId) => apiClient.post(`/schools/${id}/students/${studentId}/reset-password`),

  // Correo saliente de la plataforma
  getEmailStatus: ()   => apiClient.get('/auth/email-status'),
  sendTestEmail:  (to) => apiClient.post('/auth/email-test', { to }),
};
