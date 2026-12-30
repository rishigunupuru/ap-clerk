/** A refusal with a message fit to show. Anything else that is thrown is our own fault and stays in the server log. */
export class ServiceError extends Error {
  /** 400: the request is wrong. 404: not here. 409: something changed meanwhile. 503: not possible right now. */
  constructor(readonly status: 400 | 404 | 409 | 503, message: string) {
    super(message);
    this.name = "ServiceError";
  }
}

export const noSuchInvoice = () => new ServiceError(404, "This invoice isn't here. The example may have been started again.");
export const outOfDate = () =>
  new ServiceError(409, "This invoice has changed since you opened the page. Reload the page to see what is being asked now.");
