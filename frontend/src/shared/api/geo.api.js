import apiClient from './client';

/**
 * Catálogo geográfico de Colombia (DIVIPOLA / DANE).
 */
export const geoApi = {
  getDepartments:   ()             => apiClient.get('/geo/departments'),
  getMunicipalities: (departmentCode) => apiClient.get(`/geo/departments/${departmentCode}/municipalities`),
};
