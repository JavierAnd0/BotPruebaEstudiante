import apiClient from '../../../shared/api/client';

export const usersApi = {
  getAll:        ()          => apiClient.get('/users'),
  getById:       (id)        => apiClient.get(`/users/${id}`),
  create:        (data)      => apiClient.post('/users', data),
  update:        (id, data)  => apiClient.put(`/users/${id}`, data),
  sendLink:      (id)        => apiClient.post(`/users/${id}/send-link`),
  toggleActive:  (id)        => apiClient.delete(`/users/${id}`),
};
