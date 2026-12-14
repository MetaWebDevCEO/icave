-- Reporte diario: áreas y tipos nuevos, y evidencia distinta de PDF.

insert into public.area (nombre, activo)
select v.nombre, true
from (
  values
    ('CCI'),
    ('Control Aduanero'),
    ('Almacén de Partes')
) as v(nombre)
where not exists (
  select 1 from public.area a where a.nombre = v.nombre
);

insert into public.tipo (clave, activo)
select v.clave, true
from (
  values
    ('Central'),
    ('Encargado de brigada de emergencia')
) as v(clave)
where not exists (
  select 1 from public.tipo t where t.clave = v.clave
);

update storage.buckets
set allowed_mime_types = array[
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
]
where id = 'actdiarias';
