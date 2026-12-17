import apiClient from '../../../shared/api/client';

export const studentsApi = {
  getAll:       (params = {}) => apiClient.get('/students', { params }),
  getById:      (id)          => apiClient.get(`/students/${id}`),
  create:       (data)        => apiClient.post('/students', data),
  update:       (id, data)    => apiClient.put(`/students/${id}`, data),
  toggleActive: (id)          => apiClient.delete(`/students/${id}`),
  enroll:       (id, data)    => apiClient.post(`/students/${id}/enroll`, data),

  // ─── Importación masiva (Excel) ────────────────────────────────────────────
  importList:      ()                    => apiClient.get('/students/import'),
  importGet:       (batchId)             => apiClient.get(`/students/import/${batchId}`),
  importParse:     (payload)             => apiClient.post('/students/import/parse', payload),
  importUpdateRow: (batchId, rowNumber, data) => apiClient.put(`/students/import/${batchId}/rows/${rowNumber}`, data),
  importAddRow:    (batchId)             => apiClient.post(`/students/import/${batchId}/rows`),
  importDeleteRow: (batchId, rowNumber)  => apiClient.delete(`/students/import/${batchId}/rows/${rowNumber}`),
  importConfirm:   (batchId)             => apiClient.post(`/students/import/${batchId}/confirm`),
  importDiscard:   (batchId)             => apiClient.delete(`/students/import/${batchId}`),
};
