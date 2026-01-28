FROM dockurr/tor:latest

USER root

COPY torrc /etc/tor/torrc
COPY init-fix-permissions.sh /usr/local/bin/init-fix-permissions

RUN chmod +x /usr/local/bin/init-fix-permissions && \
    mkdir -p /var/lib/tor

ENTRYPOINT ["/usr/local/bin/init-fix-permissions"]

CMD ["tor", "-f", "/etc/tor/torrc"]
