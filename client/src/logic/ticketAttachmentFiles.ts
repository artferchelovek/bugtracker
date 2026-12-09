export const ticketAttachmentAccept = ".log,.txt,.har,.png,.jpg,.jpeg";

const fileLimit = 25 * 1024 * 1024;
const allowedFile = /\.(log|txt|har|png|jpg|jpeg)$/i;

export function isSupportedTicketAttachment(file: File) {
  return allowedFile.test(file.name) && file.size <= fileLimit;
}
