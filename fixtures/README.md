# Local Fixture Notes

Use this file to document the DWGs you keep in `fixtures/local/` locally.

For each sample, note:

- file name
- expected dominant entity types
- whether text / inserts / layers should be visible
- unsupported types you expect
- rough parse / render timing notes

Suggested template:

```md
## example-small-01.dwg

- Contains: LINE, LWPOLYLINE, CIRCLE, TEXT
- Expected result: floorplan outline recognisable, labels readable
- Unsupported: none
- Notes: renders cleanly, good smoke test
```
