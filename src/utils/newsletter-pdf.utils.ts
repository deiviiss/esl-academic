import { jsPDF } from "jspdf"
import { VocabularyImage, VocabularySet } from "@/interfaces/newsletter.interface"

type PageOrientation = "portrait" | "landscape"

interface LoadedImageData {
  dataUrl: string
  width: number
  height: number
}

interface PreparedCard {
  image: VocabularyImage
  loaded: LoadedImageData | null
  orientation: PageOrientation
}

const MARGIN_MM = 10
const GAP_MM = 5
const HEADER_HEIGHT_MM = 25
const IMG_PADDING_MM = 4
const COLS = 2
const ROWS = 2
const CARDS_PER_PAGE = COLS * ROWS

const loadImage = (url: string): Promise<LoadedImageData> =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.src = url
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext("2d")
      if (!ctx) {
        reject(new Error("Canvas error"))
        return
      }
      ctx.drawImage(img, 0, 0)
      resolve({
        dataUrl: canvas.toDataURL("image/jpeg", 0.85),
        width: img.width,
        height: img.height,
      })
    }
    img.onerror = reject
  })

/**
 * Generates a printable vocabulary flashcard PDF document from a VocabularySet.
 * Vertical images keep the original portrait layout; horizontal images use landscape 2x2 pages
 * while preserving their original aspect ratio.
 */
export const generateVocabularyPDF = async (
  set: VocabularySet,
  newsletterTitle: string,
  dateStr: string
) => {
  const sortedImages = [...set.images].sort((a, b) => a.order - b.order)

  const preparedCards: PreparedCard[] = await Promise.all(
    sortedImages.map(async (image): Promise<PreparedCard> => {
      if (!image.imageUrl) {
        return { image, loaded: null, orientation: "portrait" }
      }

      try {
        // image.imageUrl is provided as a server-signed delivery URL
        const loaded = await loadImage(image.imageUrl)
        const orientation: PageOrientation =
          loaded.width > loaded.height ? "landscape" : "portrait"
        return { image, loaded, orientation }
      } catch (error) {
        console.error("Error loading image for PDF:", error)
        return { image, loaded: null, orientation: "portrait" }
      }
    })
  )

  const portraitCards = preparedCards.filter(
    (card) => card.orientation === "portrait"
  )
  const landscapeCards = preparedCards.filter(
    (card) => card.orientation === "landscape"
  )

  const initialOrientation: PageOrientation =
    portraitCards.length > 0 || preparedCards.length === 0
      ? "portrait"
      : "landscape"

  const doc = new jsPDF({
    orientation: initialOrientation,
    unit: "mm",
    format: "a4",
  })

  const drawHeader = (pageWidth: number) => {
    doc.setFontSize(16)
    doc.setTextColor(41, 37, 36)
    doc.text(`${newsletterTitle} - ${set.name}`, MARGIN_MM, MARGIN_MM + 10)

    doc.setFontSize(11)
    doc.setTextColor(120, 113, 108)
    doc.text(`Vocabulary Set - ${dateStr}`, MARGIN_MM, MARGIN_MM + 17)

    doc.setDrawColor(231, 229, 228)
    doc.line(
      MARGIN_MM,
      MARGIN_MM + 21,
      pageWidth - MARGIN_MM,
      MARGIN_MM + 21
    )
  }

  const renderOrientationGroup = (
    cards: PreparedCard[],
    orientation: PageOrientation,
    needsNewPageForFirst: boolean
  ) => {
    if (cards.length === 0) return

    if (needsNewPageForFirst) {
      doc.addPage("a4", orientation)
    }

    let pageWidth = doc.internal.pageSize.getWidth()
    let pageHeight = doc.internal.pageSize.getHeight()
    drawHeader(pageWidth)

    let currentItem = 0

    for (let i = 0; i < cards.length; i++) {
      if (i > 0 && i % CARDS_PER_PAGE === 0) {
        doc.addPage("a4", orientation)
        pageWidth = doc.internal.pageSize.getWidth()
        pageHeight = doc.internal.pageSize.getHeight()
        drawHeader(pageWidth)
        currentItem = 0
      }

      const cellWidth = (pageWidth - MARGIN_MM * 2 - GAP_MM) / COLS
      const cellHeight =
        (pageHeight - MARGIN_MM * 2 - GAP_MM - HEADER_HEIGHT_MM) / ROWS

      const col = currentItem % COLS
      const row = Math.floor(currentItem / COLS)

      const x = MARGIN_MM + col * (cellWidth + GAP_MM)
      const y = MARGIN_MM + HEADER_HEIGHT_MM + row * (cellHeight + GAP_MM)

      doc.setDrawColor(231, 229, 228)
      doc.roundedRect(x, y, cellWidth, cellHeight, 3, 3)

      const card = cards[i]
      if (card.loaded && card.loaded.width > 0 && card.loaded.height > 0) {
        const maxImgWidth = cellWidth - IMG_PADDING_MM * 2
        const maxImgHeight = cellHeight - IMG_PADDING_MM * 2

        if (orientation === "landscape") {
          const scale = Math.min(
            maxImgWidth / card.loaded.width,
            maxImgHeight / card.loaded.height
          )
          const drawWidth = card.loaded.width * scale
          const drawHeight = card.loaded.height * scale
          const drawX = x + IMG_PADDING_MM + (maxImgWidth - drawWidth) / 2
          const drawY = y + IMG_PADDING_MM + (maxImgHeight - drawHeight) / 2

          doc.addImage(
            card.loaded.dataUrl,
            "JPEG",
            drawX,
            drawY,
            drawWidth,
            drawHeight,
            undefined,
            "FAST"
          )
        } else {
          doc.addImage(
            card.loaded.dataUrl,
            "JPEG",
            x + IMG_PADDING_MM,
            y + IMG_PADDING_MM,
            maxImgWidth,
            maxImgHeight,
            undefined,
            "FAST"
          )
        }
      } else if (card.image.imageUrl) {
        doc.setFontSize(9)
        doc.text("Image not available", x + cellWidth / 2, y + cellHeight / 2, {
          align: "center",
        })
      }

      currentItem++
    }
  }

  if (preparedCards.length === 0) {
    drawHeader(doc.internal.pageSize.getWidth())
  } else {
    renderOrientationGroup(portraitCards, "portrait", false)
    renderOrientationGroup(
      landscapeCards,
      "landscape",
      portraitCards.length > 0
    )
  }

  const safeSetName = set.name.replace(/\s+/g, "-")
  doc.save(`Vocabulary-${safeSetName}-${dateStr.replace(/\s+/g, "-")}.pdf`)
}
