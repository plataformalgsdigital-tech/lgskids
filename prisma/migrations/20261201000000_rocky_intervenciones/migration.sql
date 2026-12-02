-- El mapache se llama «Rocky» (antes «Rooky», que se confundía con el nivel «Rookie»).
-- Las intervenciones sembradas de JUNIOR·ROOKIE decían «Rooky»: se corrigen para que
-- "Voces del libro" genere los audios con el nombre bueno. La clave de cada audio sale del
-- texto, así que las frases cambiadas quedan sin audio y hay que regenerarlas.
UPDATE catalog_libro_intervencion
   SET texto = regexp_replace(texto, '\mRooky\M', 'Rocky', 'g')
 WHERE curso = 'JUNIOR' AND nivel = 'ROOKIE' AND texto ~ '\mRooky\M';
