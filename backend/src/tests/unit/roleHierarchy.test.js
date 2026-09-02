'use strict';

const { assignableRoles, canManageRole } = require('../../domain/users/roleHierarchy');

describe('domain/users/roleHierarchy', () => {
  test('school_admin gestiona a todo el personal', () => {
    expect(assignableRoles('school_admin').sort()).toEqual(['coordinator', 'school_admin', 'teacher']);
  });

  test('coordinator solo gestiona docentes', () => {
    expect(assignableRoles('coordinator')).toEqual(['teacher']);
  });

  test('roles sin permisos de gestión → []', () => {
    expect(assignableRoles('teacher')).toEqual([]);
    expect(assignableRoles('parent')).toEqual([]);
    expect(assignableRoles('superadmin')).toEqual([]);
  });

  test('canManageRole bloquea la escalada del coordinador', () => {
    expect(canManageRole('coordinator', 'teacher')).toBe(true);
    expect(canManageRole('coordinator', 'coordinator')).toBe(false);
    expect(canManageRole('coordinator', 'school_admin')).toBe(false);
    expect(canManageRole('school_admin', 'school_admin')).toBe(true);
  });

  test('assignableRoles devuelve copia (no muta el interno)', () => {
    assignableRoles('coordinator').push('school_admin');
    expect(assignableRoles('coordinator')).toEqual(['teacher']);
  });
});
