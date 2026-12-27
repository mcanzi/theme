local contours = CONTOURS

local function references(blocks)
  local inside = false
  local result = pandoc.Blocks({})
  for _, block in ipairs(blocks) do
    if block.t == "Header" then
      inside = block.classes:includes("refs")
    elseif inside and (block.t == "BulletList" or block.t == "OrderedList") then
      block = pandoc.Div({ block }, pandoc.Attr("", { "nonincremental" }))
    end
    result:insert(block)
  end
  return result
end

local function title_notes(meta)
  local notes = meta["title-notes"]
  if not notes or not meta.title then return end
  local function note(side)
    if not notes[side] then return {} end
    local text = pandoc.utils.stringify(notes[side]):gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;")
    return { pandoc.RawInline("html", '<span class="title-note ' .. side ..
      ' fragment custom" data-fragment-index="0"><span class="handwritten">' .. text .. "</span></span>") }
  end
  meta.pagetitle = meta.pagetitle or pandoc.utils.stringify(meta.title)
  local title = pandoc.Inlines(note("before"))
  title:extend(meta.title)
  title:extend(note("after"))
  meta.title = title
end

function Link(link)
  local host = link.target:match("^https?://([^/?#]+)")
  if host and host ~= "mcanzi.de" then
    link.attributes.target = "_blank"
    link.attributes.rel = "noopener"
  end
  return link
end

function Pandoc(doc)
  title_notes(doc.meta)
  local name = pandoc.path.filename(quarto.doc.input_file)
  local hash = 2166136261
  for i = 1, #name do
    hash = ((hash ~ name:byte(i)) * 16777619) % 4294967296
  end
  local contour = contours[hash % #contours + 1]
  local style = '<style>html:root { --contour: url("' .. contour .. '"); }</style>'
  doc.blocks = references(doc.blocks)
  quarto.doc.include_text("in-header", style)
  return doc
end
