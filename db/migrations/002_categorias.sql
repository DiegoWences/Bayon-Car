-- Se quita la categoría «permiso» (lo que hubiera pasa a «otro») y se añade «compra».
alter table files drop constraint files_category_check;
update files set category = 'otro' where category = 'permiso';
alter table files add constraint files_category_check
  check (category in ('seguro', 'itv', 'compra', 'factura', 'manual', 'foto', 'otro'));
