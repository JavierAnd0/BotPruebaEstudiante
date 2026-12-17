import apiClient from '../../../shared/api/client';

/**
 * Portal del Estudiante — todas las rutas resuelven al estudiante de la sesión.
 */
const portalApi = {
  getMe:          ()             => apiClient.get('/portal/me'),
  getPeriods:     ()             => apiClient.get('/portal/periods'),
  getSummary:     (periodId)     => apiClient.get('/portal/summary', { params: periodId ? { periodId } : {} }),
  getReportCards: ()             => apiClient.get('/portal/report-cards'),
};

export default portalApi;
